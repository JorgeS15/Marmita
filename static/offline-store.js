// Partilhado pela aplicação, pelo editor offline e pelo service worker.
// Cada alteração local usa uma única transação IndexedDB, incluindo entre separadores.
let connection;
function database() {
	if (!connection) connection = new Promise((resolve, reject) => {
		const request = indexedDB.open('marmita-offline', 1);
		request.onupgradeneeded = () => request.result.createObjectStore('copies');
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	return connection;
}

/** @returns {Promise<any>} */
export async function change(update = null) {
	const db = await database();
	return new Promise((resolve, reject) => {
		const tx = db.transaction('copies', update ? 'readwrite' : 'readonly');
		const store = tx.objectStore('copies');
		const request = store.get('active');
		let state;
		request.onsuccess = () => {
			state = request.result;
			if (!update) return;
			try {
				const next = update(state, store);
				if (next === undefined) return;
				state = next;
				if (state === null) store.delete('active');
				else {
					state.stamp = crypto.randomUUID();
					store.put(state, 'active');
				}
			} catch (error) { tx.abort(); reject(error); }
		};
		tx.oncomplete = () => resolve(state);
		tx.onabort = () => reject(tx.error);
	});
}

export function park(state, store) {
	if (state?.ops.length || state?.refresh) store.put(state, 'pending:' + state.scope);
	return null;
}

// Só uma resposta autenticada da mesma conta pode recuperar uma fila suspensa.
async function install(snapshot, previous) {
	const db = await database();
	return new Promise((resolve, reject) => {
		const tx = db.transaction('copies', 'readwrite');
		const store = tx.objectStore('copies');
		const active = store.get('active');
		const parked = store.get('pending:' + snapshot.scope);
		let result = 'changed';
		parked.onsuccess = () => {
			if (active.result?.stamp !== previous?.stamp) return;
			const state = parked.result ?? { ...snapshot, saved: Date.now(), ops: [] };
			result = parked.result ? 'restored' : 'installed';
			state.stamp = crypto.randomUUID();
			store.put(state, 'active');
			store.delete('pending:' + snapshot.scope);
		};
		tx.oncomplete = () => resolve(result);
		tx.onabort = () => reject(tx.error);
	});
}

export async function exchange(owner, background = false) {
	const state = await change();
	if (state && state.owner !== owner) return 'account';
	if (state?.conflict) return 'conflict';
	const pending = !!state?.ops.length;
	if (background && !pending && !state?.refresh) return 'ok';
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 15000);
	try {
		const response = await fetch('/api/offline', {
			method: pending ? 'POST' : 'GET', cache: 'no-store', redirect: 'manual',
			signal: controller.signal,
			headers: pending ? { 'content-type': 'application/json' } : {},
			body: pending ? JSON.stringify({ scope: state.scope, ops: state.ops }) : undefined
		});
		if ([401,403].includes(response.status) || response.type === 'opaqueredirect') {
			if (state) await change((now, store) => now?.stamp === state.stamp ? park(now, store) : undefined);
			return 'account';
		}
		if (response.status === 409 && pending) {
			const conflict = await response.json();
			await change(now => now?.stamp === state.stamp ? { ...now, conflict } : undefined);
			return 'conflict';
		}
		if (!response.ok) return 'retry';
		const snapshot = await response.json();
		if (snapshot.owner !== owner || !snapshot.scope) return 'account';
		if (!background && localStorage.getItem('marmita-offline-owner') !== String(owner)) return 'account';
		const result = await install(snapshot, state);
		if (result === 'restored') return exchange(owner, background);
		if (result === 'changed') return 'changed';
		return 'ok';
	} catch { return 'retry'; }
	finally { clearTimeout(timer); }
}

// Repetir um envio é seguro, mesmo quando o servidor confirmou mas a resposta se perdeu.
export async function sync(owner, background = false) {
	const run = async () => {
		// Uma edição pode chegar durante o pedido. Repetir com a nova fila,
		// sem recriar uma cópia entretanto apagada nem bloquear outros separadores.
		for (let attempt = 0; attempt < 3; attempt++) {
			const result = await exchange(owner, background);
			if (result !== 'changed') return result;
			const current = await change();
			if (current?.owner !== owner) return 'account';
			if (!current.ops.length && !current.refresh) return 'ok';
		}
		return 'retry';
	};
	return navigator.locks ? navigator.locks.request('marmita-sync', run) : run();
}

export async function schedule() {
	try {
		const registration = await navigator.serviceWorker.getRegistration();
		const manager = /** @type {{sync?: {register(tag: string): Promise<void>}}} */ (registration);
		await manager?.sync?.register('marmita-edits');
	} catch { /* Repetir ao recuperar ligação ou ao reabrir. */ }
}
