<script>
	import { onMount } from 'svelte';
	import { enabled, forget, syncOffline } from '$lib/offline.js';
	/** @type {{userId:number}} */
	let { userId } = $props();
	let active = $state(false);
	let supported = $state(false);
	let busy = $state(false);
	let info = $state('');
	let key = $state('');
	let message = $state('');
	let working = $state(false);
	onMount(() => {
		active = enabled(userId);
		supported = 'serviceWorker' in navigator && window.isSecureContext;
	});

	async function save() {
		busy = true;
		const ok = await syncOffline(userId, true);
		active = enabled(userId);
		info = ok ? 'Cópia atualizada neste dispositivo.' : 'Não foi possível guardar. Confirma a ligação e o espaço disponível.';
		busy = false;
	}

	/** @param {string} action */
	async function widget(action) {
		key = message = '';
		working = true;
		try {
			const res = await fetch('/api/widget', { method: 'POST', body: new URLSearchParams({ action }) });
			if (!res.ok) throw new Error();
			if (action === 'create') key = (await res.json()).token;
			else message = 'Acesso revogado. O widget será limpo na próxima consulta.';
		} catch { message = 'Não foi possível contactar o servidor.'; }
		finally { working = false; }
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(key);
			message = 'Chave copiada. Cola-a na configuração do widget.';
		} catch { message = 'Seleciona a chave e copia-a manualmente.'; }
	}
</script>

<section class="card stack">
	<h2>Modo offline</h2>
	<p class="muted small">Sem rede, podes editar o inventário e as preparações, planear refeições e confirmar consumos. A Marmita guarda os dados neste navegador e envia as alterações quando a ligação regressar. Usa apenas num dispositivo pessoal.</p>
	{#if supported}
		<button class="btn" disabled={busy} onclick={save}>{busy ? 'A guardar…' : active ? 'Atualizar cópia' : 'Ativar neste dispositivo'}</button>
		{#if active}
			<a href="/offline.html" data-sveltekit-reload class="btn">Abrir modo offline</a>
			<button class="btn" disabled={busy} onclick={async () => { if (await forget()) { active = false; info = 'Cópia apagada.'; } }}>Desativar e apagar</button>
		{/if}
	{:else}
		<p>Abre a Marmita por HTTPS num navegador compatível para ativar a consulta offline.</p>
	{/if}
	{#if info}<p role="status">{info}</p>{/if}
</section>

<section class="card stack">
	<h2>Widget Android</h2>
	<p class="muted small">Mostra as refeições de hoje no ecrã inicial. Adiciona o widget Marmita, gera uma chave e cola-a na app. A chave só permite consultar o dia e deixa de funcionar ao terminares esta sessão ou gerares outra.</p>
	<button class="btn" disabled={working} onclick={() => widget('create')}>Gerar nova chave</button>
	{#if key}
		<input aria-label="Chave privada do widget" readonly value={key} onclick={(e) => e.currentTarget.select()} />
		<button class="btn" onclick={copy}>Copiar chave</button>
		<a class="btn" href="marmita://widget">Abrir configuração na app</a>
	{/if}
	<button class="btn" disabled={working} onclick={() => widget('revoke')}>Revogar acesso desta sessão</button>
	{#if message}<p role="status">{message}</p>{/if}
</section>
