<script>
	import '../app.css';
	import { onMount } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import TabBar from '$lib/components/TabBar.svelte';
	import { detectAndroidApp } from '$lib/android.js';
	import { syncOffline, enabled, forget } from '$lib/offline.js';
	import { page } from '$app/state';
	import { change } from '../../static/offline-store.js';

	let { data, children } = $props();

	let offline = $state(false);
	let refreshing = false;
	let saved = $state(false);
	let pending = $state(0);
	let conflict = $state(false);
	async function synchronise() {
		const id = data.user?.id;
		await syncOffline(id);
		const state = await change().catch(() => null);
		pending = id && state?.owner === id ? state.ops.length : 0;
		conflict = pending > 0 && !!state?.conflict;
	}
	$effect(() => {
		const current = page.data;
		if (current) void synchronise();
	});

	function disconnected() {
		saved = !!data.user && enabled(data.user.id);
		offline = true;
	}

	/** Recarrega os dados se o servidor estiver acessível. */
	async function refresh() {
		if (refreshing || document.visibilityState !== 'visible') return;
		refreshing = true;
		try {
			const res = await fetch('/health', { cache: 'no-store' });
			if (!res.ok) disconnected();
			else offline = false;
			if (res.ok && data.user) {
				if (enabled(data.user.id) && (await change().catch(() => null))?.ops.length) await synchronise();
				await invalidateAll();
			}
		} catch {
			disconnected();
		} finally {
			refreshing = false;
		}
	}

	onMount(() => {
		detectAndroidApp();
		const onVisible = () => document.visibilityState === 'visible' && refresh();
		const onOffline = disconnected;
		if (!navigator.onLine) disconnected();
		/** @param {SubmitEvent} event */
		async function logout(event) {
			if (event.target instanceof HTMLFormElement && new URL(event.target.action).pathname === '/logout'
				&& data.user && enabled(data.user.id)) {
				event.preventDefault();
				if (await forget()) event.target.submit();
			}
		}
		document.addEventListener('submit', logout, true);
		document.addEventListener('visibilitychange', onVisible);
		window.addEventListener('focus', refresh);
		window.addEventListener('online', refresh);
		window.addEventListener('offline', onOffline);
		const timer = setInterval(refresh, 60_000);

		return () => {
			document.removeEventListener('submit', logout, true);
			document.removeEventListener('visibilitychange', onVisible);
			window.removeEventListener('focus', refresh);
			window.removeEventListener('online', refresh);
			window.removeEventListener('offline', onOffline);
			clearInterval(timer);
		};
	});
</script>

{#if offline || pending}
	<div class="offline" role="status">
		<span>{conflict ? 'Conflito por resolver' : pending ? 'Por enviar: ' + pending : saved ? 'Sem ligação. Edita no modo offline.' : 'Sem ligação. As alterações não serão guardadas.'}</span>
		{#if saved || pending}<a href="/offline.html" data-sveltekit-reload>{conflict ? 'Resolver' : 'Modo offline'}</a>{/if}
		<button class="btn small" onclick={refresh}>Tentar de novo</button>
	</div>
{/if}

{@render children()}

{#if data.user}
	<footer class="app-version">Marmita v{__APP_VERSION__}</footer>
	<TabBar />
{/if}

<style>
	.app-version {
		padding: 0 16px calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 16px);
		text-align: center;
		font-size: 0.8rem;
		color: var(--text-muted);
	}

	.offline {
		position: sticky;
		top: 0;
		z-index: 30;
		display: flex;
		gap: 8px;
		align-items: center;
		justify-content: space-between;
		padding: calc(8px + env(safe-area-inset-top)) 16px 8px;
		background: var(--warn-soft);
		color: var(--warn);
		font-weight: 600;
		font-size: 0.9rem;
	}
</style>
