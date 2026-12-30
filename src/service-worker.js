/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Cache apenas do "app shell" (build + ficheiros estáticos). Os dados vêm sempre do servidor.
import { build, files, version } from '$service-worker';
import { change, sync } from '../static/offline-store.js';

const sw = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));

const CACHE = `marmita-${version}`;
const OFFLINE = '/offline.html';
const ASSETS = new Set([...build, ...files]);

sw.addEventListener('sync', (raw) => {
	const event = /** @type {ExtendableEvent & {tag: string}} */ (raw);
	if (event.tag !== 'marmita-edits') return;
	event.waitUntil((async () => {
		const state = await change();
		if (!state?.ops.length && !state?.refresh) return;
		const result = await sync(state.owner, true);
		if (result === 'retry') throw new Error('Sem ligação ao servidor.');
		for (const client of await sw.clients.matchAll()) client.postMessage('marmita-sync');
	})());
});

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([...ASSETS]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k.startsWith('marmita-') && k !== CACHE).map((k) => caches.delete(k))))
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== sw.location.origin) return;

	// Assets imutáveis: cache primeiro.
	if (ASSETS.has(url.pathname)) {
		event.respondWith(
			caches.match(url.pathname).then((cached) => cached ?? fetch(request))
		);
		return;
	}

	// Navegação: rede primeiro; sem ligação, mostra a página offline.
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request).then(async (res) => {
				if (res.status >= 500) return (await caches.match(OFFLINE)) ?? res;
				return res;
			}).catch(async () => (await caches.match(OFFLINE)) ?? Response.error())
		);
	}
	// Restantes pedidos (dados, ações): rede, sem cache.
});

// ——— Notificações push ———

sw.addEventListener('push', (event) => {
	/** @type {{ title?: string, body?: string, url?: string, tag?: string }} */
	let msg = {};
	try {
		msg = event.data?.json() ?? {};
	} catch {
		msg = { body: event.data?.text() };
	}
	event.waitUntil(
		sw.registration.showNotification(msg.title || 'Marmita', {
			body: msg.body || '',
			tag: msg.tag,
			icon: '/icons/icon-192.png',
			badge: '/icons/icon-192.png',
			data: { url: msg.url || '/' }
		})
	);
});

sw.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const url = new URL(event.notification.data?.url || '/', sw.location.origin).href;
	event.waitUntil(
		sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
			const open = list.find((c) => c.url.startsWith(sw.location.origin));
			if (open) return open.navigate(url).then((c) => (c ?? open).focus());
			return sw.clients.openWindow(url);
		})
	);
});
