<script>
	import { onDestroy, untrack } from 'svelte';
	import { deserialize } from '$app/forms';
	import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
	import PersonPicker from './PersonPicker.svelte';
	import { weekStartOf } from '$lib/dates.js';
	import { page } from '$app/state';

	/**
	 * Edição direta de uma preparação: grava sozinha ao mudar e ao fechar o painel.
	 * @type {{
	 *   prep: { id: number, title: string, notes: string, date: string, person_id: number | null },
	 *   users: { id: number, display_name: string, color: string }[],
	 *   week: string
	 * }}
	 */
	let { prep, users, week } = $props();

	// Valores iniciais lidos uma só vez: a atualização dos dados em segundo plano
	// não pode reescrever o que está a ser escrito (o painel é recriado ao mudar de preparação).
	const initial = untrack(() => ({ ...prep }));

	/** @type {HTMLFormElement | undefined} */
	let form = $state();
	/** '' | 'pending' | 'saving' | 'saved' | 'error' */
	let status = $state('');
	let message = $state('');
	/** @type {ReturnType<typeof setTimeout> | undefined} */
	let timer;
	let dirty = false;
	let saving = false;
	let closing = false;
	/** @type {FormData | undefined} */
	let queued;
	let login = $state(false);
	let original = $state(untrack(() => JSON.stringify({
		id: initial.id, owner: page.data.user?.id, title: initial.title, date: initial.date,
		notes: initial.notes, person_id: initial.person_id
	})));

	beforeNavigate(({ cancel }) => {
		if (status === 'error' && !confirm('Há alterações por guardar. Sair e perder estas alterações?')) cancel();
	});

	/** @param {boolean} [keepalive] */
	async function save(keepalive = false) {
		clearTimeout(timer);
		if (!dirty || saving || (!queued && !form)) return;
		const data = queued ?? new FormData(form);
		queued = undefined;
		data.set('original', original);
		data.set('autosave', '1');
		if (!String(data.get('title') ?? '').trim()) {
			status = 'error';
			message = 'O nome não pode ficar vazio.';
			return;
		}
		dirty = false;
		login = false;
		saving = true;
		status = 'saving';
		try {
			const res = await fetch('?/prepUpdate', {
				method: 'POST', body: data, headers: { 'x-sveltekit-action': 'true', accept: 'application/json' },
				keepalive
			});
			const result = deserialize(await res.text());
			if (res.redirected || result.type === 'redirect' || res.status === 401) {
				login = true;
				throw Error('Sessão expirada. Entra na mesma conta noutro separador e tenta novamente.');
			}
			if (result.type === 'failure') throw Error(String(result.data?.error ?? 'Não foi possível guardar.'));
			if (!res.ok || result.type !== 'success' || result.data?.saved !== true || !result.data.base)
				throw Error('O servidor não confirmou a gravação.');
			original = JSON.stringify(result.data.base);
			status = dirty ? 'pending' : 'saved';
			const date = String(data.get('date'));
			const monday = !!page.data.settings?.weekStartsMonday;
			if (!dirty && !closing && !keepalive && weekStartOf(date, monday) !== week) {
				await goto('/?w=' + weekStartOf(date, monday) + '&preparacao=' + prep.id, { replaceState: true, noScroll: true });
			}
		} catch (err) {
			status = 'error';
			message = err instanceof Error ? err.message : 'Não foi possível guardar.';
			dirty = true;
		} finally {
			saving = false;
			if (status !== 'error' && dirty) void save(closing);
			else if (closing && status === 'saved') void invalidateAll();
		}
	}

	function schedule() {
		// Preservar a última edição mesmo se o painel fechar durante um pedido.
		queued = new FormData(form);
		dirty = true;
		status = 'pending';
		clearTimeout(timer);
		timer = setTimeout(() => save(), 800);
	}

	// Ao mudar de app ou fechar a PWA, grava já o que estiver pendente.
	$effect(() => {
		const flush = () => {
			if (dirty && document.visibilityState === 'hidden') save(true);
		};
		const onHide = () => {
			if (dirty) save(true);
		};
		document.addEventListener('visibilitychange', flush);
		window.addEventListener('pagehide', onHide);
		return () => {
			document.removeEventListener('visibilitychange', flush);
			window.removeEventListener('pagehide', onHide);
		};
	});

	onDestroy(() => {
		closing = true;
		if (dirty && status !== 'error') void save(true);
		else if (status === 'saved') invalidateAll();
	});
</script>

<form
	method="POST"
	action="?/prepUpdate"
	class="stack"
	bind:this={form}
	oninput={schedule}
	onchange={schedule}
	onsubmit={(e) => {
		e.preventDefault();
		dirty = true;
		save();
	}}
>
	<input type="hidden" name="original" value={original} />
	<input type="hidden" name="w" value={week} />
	<input type="hidden" name="id" value={initial.id} />
	<label class="field">
		<span>Preparação</span>
		<input type="text" name="title" required maxlength="100" value={initial.title} />
	</label>
	<PersonPicker {users} value={initial.person_id} />
	<label class="field">
		<span>Dia</span>
		<input type="date" name="date" value={initial.date} required />
	</label>
	<label class="field">
		<span>Notas</span>
		<textarea name="notes" maxlength="2000" rows="5" placeholder="Ingredientes, passos, o que descongelar…">{initial.notes}</textarea>
	</label>
	<p class="save-status small" aria-live="polite">
		{#if status === 'pending' || status === 'saving'}
			<span class="muted">A guardar…</span>
		{:else if status === 'saved'}
			<span class="ok">✓ Guardado</span>
		{:else if status === 'error'}
			<span class="err">{message}</span>
			{#if login}<a href="/login" target="_blank" rel="noopener">Iniciar sessão</a>{/if}
			<button class="btn small" type="submit">Tentar guardar novamente</button>
		{:else}
			<span class="muted">As alterações são guardadas automaticamente.</span>
		{/if}
	</p>
	<noscript><button class="btn primary">Guardar</button></noscript>
</form>

<style>
	.save-status {
		margin: 0;
		min-height: 1.2em;
	}

	.ok {
		color: var(--ok);
		font-weight: 600;
	}

	.err {
		color: var(--danger);
		font-weight: 600;
	}
</style>
