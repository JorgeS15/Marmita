// Testes de ponta a ponta contra o servidor de produção (build/). Corre `npm run build` antes.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const BUILD = join(import.meta.dirname, '..', 'build', 'index.js');
const PORT = 4100 + Math.floor(Math.random() * 800);
const B = `http://localhost:${PORT}`;
const DATA = mkdtempSync(join(tmpdir(), 'marmita-http-'));

/** @type {import('node:child_process').ChildProcess | undefined} */
let server;
let cookie = '';

/**
 * Pedido como o browser o faria (Origin igual ao host, sem seguir redirects).
 * @param {string} path
 * @param {Record<string, string | string[]>} [body] envia POST de formulário
 * @param {Record<string, string>} [headers]
 */
async function req(path, body, headers = {}) {
	/** @type {RequestInit} */
	const init = { redirect: 'manual', headers: { cookie, ...headers } };
	if (body) {
		const f = new URLSearchParams();
		for (const [k, v] of Object.entries(body)) for (const x of [v].flat()) f.append(k, x);
		init.method = 'POST';
		init.body = f;
		init.headers = { origin: B, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded', ...init.headers };
	}
	return fetch(B + path, init);
}

/** Ação de formulário pedida pelo use:enhance (resposta JSON). @param {string} path @param {Record<string, string | string[]>} body */
async function action(path, body) {
	const res = await req(path, body, { accept: 'application/json', 'x-sveltekit-action': 'true' });
	return /** @type {{ type: string, status?: number, location?: string, data?: string }} */ (await res.json());
}

const q = (/** @type {string} */ sql, /** @type {any[]} */ ...a) => {
	const d = new DatabaseSync(join(DATA, 'marmita.db'), { readOnly: true });
	try {
		return /** @type {any[]} */ (d.prepare(sql).all(...a));
	} finally {
		d.close();
	}
};

describe.skipIf(!existsSync(BUILD))('servidor (build)', () => {
	beforeAll(async () => {
		server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', BUILD], {
			env: {
				...process.env,
				PORT: String(PORT),
				DATA_DIR: DATA,
				ORIGIN: B,
				BACKUP_KEEP: '0',
				TZ: 'Europe/Lisbon',
				ANDROID_PACKAGE: undefined,
				ANDROID_CERT_SHA256: undefined
			},
			stdio: 'ignore'
		});
		for (let i = 0; i < 100; i++) {
			try {
				if ((await fetch(`${B}/health`)).ok) return;
			} catch {
				/* ainda a arrancar */
			}
			await new Promise((r) => setTimeout(r, 100));
		}
		throw new Error('o servidor não arrancou');
	}, 20_000);

	afterAll(() => {
		server?.kill();
	});

	test('sem contas, tudo leva ao /setup', async () => {
		expect((await req('/')).headers.get('location')).toBe('/setup');
		expect((await req('/inventario')).headers.get('location')).toBe('/setup');
	});

	test('/health identifica a Marmita antes do setup', async () => {
		const res = await req('/health');
		expect(res.status).toBe(200);
		expect(res.headers.get('x-marmita-health')).toBe('1');
		expect(await res.text()).toBe('ok');
	});

	test('assetlinks.json é público (mesmo sem contas) e leva a impressão digital', async () => {
		const res = await req('/.well-known/assetlinks.json');
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toContain('application/json');
		const [link] = await res.json();
		expect(link.target.package_name).toBe('io.github.jorges15.marmita');
		expect(link.target.sha256_cert_fingerprints).toEqual([
			'5A:DF:44:D3:47:49:1C:7B:8C:19:5B:BE:44:9C:70:07:C1:67:40:6B:12:D2:FA:83:2A:88:88:DF:E3:D0:48:08'
		]);
	});

	test('setup cria a primeira conta e entra', async () => {
		const bad = await action('/setup', { username: 'jorge', password: 'curta', password_confirm: 'curta' });
		expect(bad.type).toBe('failure');

		const res = await req('/setup', { username: 'Jorge', display_name: 'Jorge', password: 'segredo-123', password_confirm: 'segredo-123' });
		expect(res.status).toBe(303);
		const set = res.headers.get('set-cookie') ?? '';
		expect(set).toMatch(/marmita_session=[^;]+;.*HttpOnly/i);
		expect(set).not.toMatch(/Secure/i); // http://localhost
		cookie = set.split(';')[0];
		expect((await req('/')).status).toBe(200);
	});

	test('depois do setup, /setup já não está disponível', async () => {
		expect((await req('/setup')).headers.get('location')).toBe('/');
		const anon = await fetch(`${B}/setup`, {
			method: 'POST',
			redirect: 'manual',
			headers: { origin: B, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' },
			body: 'username=intruso&password=segredo-123&password_confirm=segredo-123'
		});
		expect(anon.headers.get('location')).toBe('/login');
		expect(q('SELECT username FROM users').map((u) => u.username)).toEqual(['jorge']);
	});

	test('sem sessão: páginas e endpoints pedem login', async () => {
		const anon = (/** @type {string} */ p) => fetch(B + p, { redirect: 'manual' });
		expect((await anon('/inventario')).headers.get('location')).toBe('/login?next=%2Finventario');
		expect((await anon('/definicoes/backup')).status).toBe(303);
		expect((await anon('/definicoes/export')).status).toBe(303);
		expect((await anon('/ideias/1')).status).toBe(303);
	});

	test('CSRF: POST de outra origem é bloqueado, localhost e IP são aceites', async () => {
		const evil = await req('/inventario/novo', { name: 'x', quantity: '1' }, { origin: 'https://evil.example' });
		expect(evil.status).toBe(403);
		const noOrigin = await fetch(`${B}/inventario/novo`, {
			method: 'POST',
			redirect: 'manual',
			headers: { cookie, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' },
			body: 'name=x&quantity=1'
		});
		expect(noOrigin.status).toBe(403);
		const viaIp = await fetch(`http://127.0.0.1:${PORT}/inventario/novo`, {
			method: 'POST',
			redirect: 'manual',
			headers: { cookie, accept: 'text/html', origin: `http://127.0.0.1:${PORT}`, 'content-type': 'application/x-www-form-urlencoded' },
			body: 'name=Via+IP&quantity=1'
		});
		expect(viaIp.status).toBe(303);
	});

	test('login: erro, sucesso e next só interno', async () => {
		const wrong = await fetch(`${B}/login`, {
			method: 'POST',
			headers: { origin: B, 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json', 'x-sveltekit-action': 'true' },
			body: 'username=jorge&password=errada'
		});
		expect((await wrong.json()).type).toBe('failure');
		const ok = await fetch(`${B}/login?next=//evil.example`, {
			method: 'POST',
			redirect: 'manual',
			headers: { origin: B, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' },
			body: 'username=JORGE&password=segredo-123'
		});
		expect(ok.status).toBe(303);
		expect(ok.headers.get('location')).toBe('/');
		const backslash = await fetch(`${B}/login?next=/%5Cevil.example`, {
			method: 'POST',
			redirect: 'manual',
			headers: { origin: B, accept: 'text/html', 'content-type': 'application/x-www-form-urlencoded' },
			body: 'username=jorge&password=segredo-123'
		});
		expect(backslash.headers.get('location')).toBe('/');
	});

	test('cópia offline privada e chave do widget limitada e revogável', async () => {
		expect((await fetch(B + '/api/offline')).status).toBe(401);
		expect((await fetch(B + '/api/widget')).status).toBe(401);
		expect((await req('/api/widget', { action: 'create' }, { cookie: '' })).status).toBe(401);
		const snapshot = await req('/api/offline');
		expect(snapshot.headers.get('cache-control')).toContain('no-store');
		const copy = await snapshot.json();
		expect(copy.days).toHaveLength(7);
		expect(copy.items.some((/** @type {any} */ i) => i.name === 'Via IP')).toBe(true);
		expect(JSON.stringify(copy)).not.toContain('"notes"');
		const create = async () => (await (await req('/api/widget', { action: 'create' })).json()).token;
		const read = (/** @type {string} */ token) => fetch(B + '/api/widget', { headers: { authorization: 'Bearer ' + token } });
		const token = await create();
		const result = await read(token);
		expect(result.status).toBe(200);
		expect(Object.keys(await result.json())).toEqual(['date', 'meals']);
		expect((await fetch(B + '/api/offline', { headers: { authorization: 'Bearer ' + token } })).status).toBe(401);
		const next = await create();
		expect((await read(token)).status).toBe(401);
		expect((await read(next)).status).toBe(200);
		expect((await req('/api/widget', { action: 'revoke' })).status).toBe(204);
		expect((await read(next)).status).toBe(401);
	});

	test('offline: grava uma única vez, liga itens locais e reverte o lote em conflito', async () => {
		const snapshot = await (await req('/api/offline')).json();
		const send = (/** @type {any[]} */ ops, scope = snapshot.scope, auth = cookie) =>
			fetch(B + '/api/offline', {
				method: 'POST', headers: { cookie: auth, origin: B, 'content-type': 'application/json' },
				body: JSON.stringify({ scope, ops })
			});
		const item = { key: crypto.randomUUID(), kind: 'item', action: 'create',
			fields: { name: 'Sopa offline', quantity: 3, category: 'sopa', location: 'congelador' } };
		const meal = { key: crypto.randomUUID(), kind: 'meal', action: 'create', itemRev: item.key,
			fields: { date: snapshot.days[1].date, slot: 'jantar', item_id: item.key, units: 0.5 } };
		expect((await send([item], 'outra-conta')).status).toBe(403);
		expect((await send([item], snapshot.scope, '')).status).toBe(401);
		expect((await send([item, { ...meal, fields: { ...meal.fields, units: 4 } }])).status).toBe(409);
		expect(q("SELECT id FROM items WHERE name='Sopa offline'")).toHaveLength(0);
		expect((await send([item, meal])).status).toBe(200);
		const again = await send([item, meal]);
		expect(again.status).toBe(200);
		const copy = await again.json();
		const saved = copy.items.find((/** @type {any} */ i) => i.name === 'Sopa offline');
		expect(saved.planned).toBe(0.5);
		const entry = copy.days[1].meals.find((/** @type {any} */ m) => m.item_id === saved.id);
		expect(q('SELECT id FROM plan_entries WHERE item_id=?', saved.id)).toHaveLength(1);
		const edit = { ...item, key: crypto.randomUUID(), id: saved.id, rev: saved.rev,
			action: 'edit', fields: { ...item.fields, quantity: 2 } };
		const move = { ...meal, key: crypto.randomUUID(), id: entry.id, rev: entry.rev,
			action: 'edit', fields: { ...meal.fields, date: copy.days[2].date, units: 1 } };
		expect((await send([edit, move])).status).toBe(200);
		const stale = await send([{ ...edit, key: crypto.randomUUID() }]);
		expect(stale.status).toBe(409);
		expect((await stale.json()).current.quantity).toBe(2);
		expect(q('SELECT date, units FROM plan_entries WHERE id=?', entry.id)[0]).toMatchObject({ date: copy.days[2].date, units: 1 });
		expect((await send([{ ...move, key: crypto.randomUUID(), action: 'remove' }])).status).toBe(409);
		const fresh = await (await req('/api/offline')).json();
		const changed = fresh.days[2].meals.find((/** @type {any} */ m) => m.id === entry.id);
		expect((await send([{ ...move, key: crypto.randomUUID(), action: 'remove', rev: changed.rev }])).status).toBe(200);
		expect(q('SELECT id FROM plan_entries WHERE id=?', entry.id)).toHaveLength(0);
	});

	test('inventário → calendário → consumo', async () => {
		expect((await req('/inventario/novo', { name: 'Bacalhau', category: 'massa_arroz', location: 'congelador', quantity: '2', stored_on: '', best_before: '', notes: '' })).status).toBe(303);
		const [{ id }] = q(`SELECT id FROM items WHERE name = 'Bacalhau'`);

		const add = await action('/?/add', { w: '2026-10-12', date: '2026-10-14', slot: 'jantar', item_id: String(id), units: '0,5', notes: '', person_id: '' });
		expect(add).toMatchObject({ type: 'redirect', location: '/?w=2026-10-11' });
		const [e] = q('SELECT id, units, status FROM plan_entries WHERE item_id = ?', id);
		expect(e).toMatchObject({ units: 0.5, status: 'planned' });

		const page = await (await req('/?w=2026-10-11')).text();
		expect(page).toContain('Bacalhau');

		await action('/?/status', { w: '2026-10-11', id: String(e.id), status: 'eaten' });
		expect(q('SELECT quantity FROM items WHERE id = ?', id)[0].quantity).toBe(1.5);

		const inv = await (await req('/inventario')).text();
		expect(inv).toContain('Acompanhamento');

		// Editar o item com um formulário aberto antes da refeição ser comida não desfaz o desconto.
		const edit = { name: 'Bacalhau à Brás', category: 'peixe', location: 'congelador', quantity: '2', quantity_original: '2', stored_on: '', best_before: '', notes: '' };
		expect((await req(`/inventario/${id}?/save`, edit)).status).toBe(303);
		expect(q('SELECT name, quantity FROM items WHERE id = ?', id)[0]).toEqual({ name: 'Bacalhau à Brás', quantity: 1.5 });
		// …mas se a quantidade foi mudada no formulário, fica a nova.
		await req(`/inventario/${id}?/save`, { ...edit, quantity: '4' });
		expect(q('SELECT quantity FROM items WHERE id = ?', id)[0].quantity).toBe(4);
	});

	test('agendar uma preparação abre-a logo no painel completo', async () => {
		const r = await action('/?/prepAdd', { w: '2026-10-11', date: '2026-10-15', title: 'Filetes na airfryer', person_id: '', notes: '' });
		const [prep] = q(`SELECT id FROM preparations WHERE title = 'Filetes na airfryer'`);
		expect(r).toMatchObject({ type: 'redirect', location: `/?w=2026-10-11&preparacao=${prep.id}` });
		const html = await (await req(r.location ?? '')).text();
		expect(html).toContain('Para quando?');
		expect(html).toContain('Ingredientes do inventário');
	});

		test('mover uma preparação para outro dia (arrastar)', async () => {
		await action('/?/prepAdd', { w: '2026-10-11', date: '2026-10-12', title: 'Para arrastar', person_id: '', notes: '' });
		const [prep] = q(`SELECT id FROM preparations WHERE title = 'Para arrastar'`);
		const r = await action('/?/prepMove', { w: '2026-10-11', id: String(prep.id), date: '2026-10-16' });
		expect(r.type).toBe('redirect');
		expect(q('SELECT date FROM preparations WHERE id = ?', prep.id)[0].date).toBe('2026-10-16');
		expect((await action('/?/prepMove', { w: '2026-10-11', id: '999999', date: '2026-10-16' })).type).toBe('error');
		expect((await action('/?/prepMove', { w: '2026-10-11', id: String(prep.id), date: 'amanhã' })).type).toBe('failure');
	});

		test('confirmar uma preparação dividida por locais e mover doses no inventário', async () => {
		await action('/?/prepAdd', { w: '2026-10-11', date: '2026-10-12', title: 'Caril dividido', person_id: '', notes: '' });
		const [prep] = q(`SELECT id FROM preparations WHERE title = 'Caril dividido'`);
		const empty = await action('/?/prepDone', { w: '2026-10-11', id: String(prep.id), target: '', name: 'Caril dividido', stored_on: '2026-10-12', units_frigorifico: '0', units_congelador: '', units_despensa: '0' });
		expect(empty).toMatchObject({ type: 'failure', status: 400 });
		const ok = await action('/?/prepDone', {
			w: '2026-10-11',
			id: String(prep.id),
			target: '',
			name: 'Caril dividido',
			category: 'carne',
			stored_on: '2026-10-12',
			units_frigorifico: '3',
			best_before_frigorifico: '2026-10-15',
			units_congelador: '2',
			best_before_congelador: '',
			units_despensa: '0',
			item_notes: ''
		});
		expect(ok.type).toBe('redirect');
		// volta ao painel da preparação, com as etiquetas das caixas abertas
		expect(ok.location).toBe(`/?w=2026-10-11&preparacao=${prep.id}&etiquetas=1`);
		const items = q(`SELECT id, location, quantity, best_before FROM items WHERE name = 'Caril dividido' ORDER BY location`);
		expect(items.map((i) => [i.location, i.quantity, i.best_before])).toEqual([
			['congelador', 2, null],
			['frigorifico', 3, '2026-10-15']
		]);
		const exported = await (await req('/definicoes/export')).json();
		const outputs = exported.prep_outputs.filter((/** @type {any} */ o) => o.prep_id === prep.id);
		expect(outputs.map((/** @type {any} */ o) => [o.item_id, o.units])).toEqual([[items[1].id, 3], [items[0].id, 2]]);
		const page = await (await req(`/?w=2026-10-11&preparacao=${prep.id}`)).text();
		expect(page).toContain('frigorífico');
		expect(page).toContain('Etiquetas para as caixas');

		const fridge = items[1].id;
		const moved = await action(`/inventario/${fridge}?/move`, { units: '1', location: 'congelador', best_before: '' });
		expect(moved).toMatchObject({ type: 'success' });
		// etiquetas para a caixa que foi para o congelador, com a data de hoje (não a do item a que se juntou)
		expect(moved.data).toContain('labelGroup');
		expect(moved.data).toContain(new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ || undefined }).format(new Date()));
		expect(q(`SELECT location, quantity FROM items WHERE name = 'Caril dividido' ORDER BY location`)).toEqual([
			{ location: 'congelador', quantity: 3 },
			{ location: 'frigorifico', quantity: 2 }
		]);
		expect((await action(`/inventario/${fridge}?/move`, { units: '9', location: 'congelador' })).type).toBe('failure');
	});

	test('eventos da etiquetadora vão para o log do servidor', async () => {
		const ok = await fetch(B + '/etiquetas/log', {
			method: 'POST',
			headers: { cookie, origin: B, 'content-type': 'application/json' },
			body: JSON.stringify({ event: 'bt-erro', detail: 'NotFoundError: teste' })
		});
		expect(ok.status).toBe(204);
		const bad = await fetch(B + '/etiquetas/log', {
			method: 'POST',
			headers: { cookie, origin: B, 'content-type': 'application/json' },
			body: JSON.stringify({ event: 'qualquer-coisa' })
		});
		expect(bad.status).toBe(400);
	});

		test('semana à segunda-feira (definição da casa)', async () => {
		await req('/definicoes?/house', { week_monday: '1', morning_snack: '1', confirmations: '1' });
		expect(q(`SELECT value FROM settings WHERE key = 'week_monday'`)[0].value).toBe('1');
		const html = await (await req('/?w=2026-10-15')).text();
		expect(html).toContain('12–18 out');
		expect(html).toContain('id="d-2026-10-18"');
		expect(html).not.toContain('id="d-2026-10-11"');
		await req('/definicoes?/house', { morning_snack: '1', confirmations: '1' });
		expect(await (await req('/?w=2026-10-15')).text()).toContain('11–17 out');
	});

	test('guardar um item volta ao inventário com os filtros', async () => {
		const [it] = q(`SELECT id FROM items ORDER BY id LIMIT 1`);
		const page = await (await req(`/inventario/${it.id}?voltar=${encodeURIComponent('local=congelador')}`)).text();
		expect(page).toContain('href="/inventario?local=congelador"');
		const r = await req(`/inventario/${it.id}?/save`, { name: 'Com filtro', category: 'outro', location: 'congelador', quantity: '1', quantity_original: '1', stored_on: '', best_before: '', notes: '', voltar: 'local=congelador' });
		expect(r.headers.get('location')).toBe('/inventario?local=congelador');
		const n = await req('/inventario/novo', { name: 'Novo filtrado', category: 'outro', location: 'frigorifico', quantity: '1', stored_on: '', best_before: '', notes: '', voltar: 'local=frigorifico&q=x' });
		expect(n.headers.get('location')).toBe('/inventario?q=x&local=frigorifico');
	});

		test('erros de validação respondem 400 e não 500', async () => {
		const cases = [
			['/?/add', { date: 'ontem', slot: 'jantar', title: 'x' }],
			['/?/add', { date: '2026-10-14', slot: 'ceia', title: 'x' }],
			['/?/add', { date: '2026-10-14', slot: 'jantar', item_id: 'abc' }],
			['/?/add', { date: '2026-10-14', slot: 'jantar', item_id: '999999' }],
			['/?/add', { date: '2026-10-14', slot: 'jantar', title: 'x', units: '0' }],
			['/?/status', { id: 'x', status: 'eaten' }],
			['/?/status', { id: '1', status: 'roubado' }],
			['/?/prepAdd', { date: '2026-10-14', title: '' }],
			['/inventario/novo', { name: '', quantity: '1' }],
			['/inventario/novo', { name: 'x', quantity: '-1' }],
			['/ideias/nova', { title: '' }]
		];
		for (const [path, body] of /** @type {[string, Record<string, string>][]} */ (cases)) {
			const r = await action(path, body);
			expect(r.type, `${path} ${JSON.stringify(body)}`).toBe('failure');
			expect(r.status).toBe(400);
		}
	});

	test('ideias: criar, planear como preparação e mover como refeição', async () => {
		await req('/ideias/nova', { title: 'Lasanha', body: 'Forno 40 min' });
		const [idea] = q(`SELECT id FROM ideas WHERE title = 'Lasanha'`);
		const copy = await action(`/ideias/${idea.id}?/plan`, { kind: 'prep', dates: ['2026-10-15', '2026-10-16'], person_id: '' });
		expect(copy.type).toBe('success');
		expect(q(`SELECT date, notes FROM preparations WHERE title = 'Lasanha' ORDER BY date`)).toEqual([
			{ date: '2026-10-15', notes: 'Forno 40 min' },
			{ date: '2026-10-16', notes: 'Forno 40 min' }
		]);

		const move = await action(`/ideias/${idea.id}?/plan`, { kind: 'meal', dates: '2026-10-20', slot: 'almoco', person_id: '1', move: 'on' });
		expect(move).toMatchObject({ type: 'redirect', location: '/?w=2026-10-18' });
		expect(q(`SELECT date, slot, person_id, item_id FROM plan_entries WHERE title = 'Lasanha'`)).toEqual([
			{ date: '2026-10-20', slot: 'almoco', person_id: 1, item_id: null }
		]);
		expect(q('SELECT id FROM ideas WHERE id = ?', idea.id)).toEqual([]);
		expect((await req(`/ideias/${idea.id}`)).status).toBe(404);
	});

	test.each(['meal', 'prep'])('mover ideia longa para %s preserva o texto original', async kind => {
		const title = 'Longa ' + kind;
		const body = 'a'.repeat(2400) + 'FIM';
		await req('/ideias/nova', { title, body });
		const [idea] = q('SELECT id FROM ideas WHERE title=?', title);
		const path = '/ideias/' + idea.id + '?/plan';
		const form = { kind, dates: '2026-10-20', slot: 'almoco', move: 'on' };
		expect((await action(path, form)).type).toBe('failure');
		expect(q('SELECT body FROM ideas WHERE id=?', idea.id)[0].body).toBe(body);
		expect((await action(path, { ...form, move: '' })).type).toBe('success');
		expect(q('SELECT body FROM ideas WHERE id=?', idea.id)[0].body).toBe(body);
	});

	test('descarregar a BD e exportar JSON', async () => {
		const db = await req('/definicoes/backup');
		expect(db.status).toBe(200);
		const bytes = new Uint8Array(await db.arrayBuffer());
		expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe('SQLite format 3');

		await req('/definicoes'); // gera as chaves VAPID
		const json = await (await req('/definicoes/export')).json();
		expect(Object.keys(json)).toEqual(expect.arrayContaining(['items', 'plan_entries', 'preparations', 'prep_ingredients', 'prep_outputs', 'ideas']));
		expect(JSON.stringify(json.settings)).not.toContain('vapid');
	});

	test('impressão com sessão expirada nunca devolve sucesso do login', async () => {
		const r = await fetch(B + '/etiquetas/ha', { method: 'POST', headers: { origin: B, 'content-type': 'application/json' }, body: '{}' });
		expect(r.status).toBe(401);
		expect(r.redirected).toBe(false);
		expect((await r.json()).message).toContain('Sessão');
	});

	test('push: rejeita subscrições com chaves inválidas', async () => {
		const sub = (/** @type {string} */ p256dh, /** @type {string} */ auth) =>
			fetch(`${B}/definicoes/push`, {
				method: 'POST',
				headers: { cookie, origin: B, 'content-type': 'application/json' },
				body: JSON.stringify({ endpoint: 'https://push.example/abc', keys: { p256dh, auth } })
			});
		expect((await sub('AAAA', 'AAAA')).status).toBe(400);
		const pub = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString('base64url');
		expect((await sub(pub, Buffer.alloc(16, 2).toString('base64url'))).status).toBe(200);
	});

	test('offline: editar preparação, reservar ingredientes, concluir e consumir sem duplicar', async () => {
		const snapshot = await (await req('/api/offline')).json();
		const send = (/** @type {any[]} */ ops) => fetch(B + '/api/offline', {
			method: 'POST', headers: { cookie, origin: B, 'content-type': 'application/json' },
			body: JSON.stringify({ scope: snapshot.scope, ops })
		});
		const key = () => crypto.randomUUID();
		const date = snapshot.days[2].date;
		const source = { key: key(), kind: 'item', action: 'create',
			fields: { name: 'Feijão seco', quantity: 3, category: 'outro', location: 'despensa' } };
		const ingredient = { item_id: source.key, units: 1, rev: source.key };
		const prep = { key: key(), kind: 'prep', action: 'create', ingredients: [ingredient],
			fields: { date, title: 'Feijão', person_id: snapshot.owner, memo: 'Demolhar' } };
		const meal = { key: key(), kind: 'meal', action: 'create', prepRev: prep.key,
			fields: { date, slot: 'jantar', units: 1.5, prep_id: prep.key } };
		const edit = { ...prep, key: key(), id: prep.key, rev: prep.key, action: 'edit',
			linked: [{ id: meal.key, rev: meal.key }],
			fields: { ...prep.fields, title: 'Feijoada offline' }, ingredients: [{ ...ingredient, units: 0.5 }] };
		const wrongLink = { ...edit, linked: [{ id: meal.key, rev: 'antiga' }] };
		expect((await send([source, prep, meal, wrongLink])).status).toBe(409);
		expect(q("SELECT id FROM items WHERE name='Feijão seco'")).toHaveLength(0);
		const initial = [source, prep, meal, edit];
		const first = await send(initial);
		expect(first.status).toBe(200);
		const copy = await first.json();
		const saved = copy.days[2].preparations.find((/** @type {any} */ p) => p.title === 'Feijoada offline');
		expect(saved.memo).toBe('Demolhar');
		expect(saved.ingredients[0].units).toBe(0.5);
		expect(q("SELECT planned FROM item_stock WHERE name='Feijão seco'")[0].planned).toBe(0.5);
		const done = { key: key(), kind: 'prep', action: 'complete', rev: edit.key, id: prep.key,
			fields: { target: 'stock', location: 'frigorifico', category: 'carne', units: 4, name: 'Feijoada offline', stored_on: date },
			ingredients: edit.ingredients, linked: [{ id: meal.key, rev: edit.key }] };
		const eat = { key: key(), kind: 'meal', action: 'status', id: meal.key, rev: done.key, itemRev: done.key,
			fields: { status: 'eaten' } };
		const batch = [...initial, done, eat];
		expect((await send(batch)).status).toBe(200);
		expect((await send(batch)).status).toBe(200);
		const stock = () => q("SELECT quantity FROM items WHERE name='Feijoada offline'")[0].quantity;
		expect(stock()).toBe(2.5);
		expect(q("SELECT quantity FROM items WHERE name='Feijão seco'")[0].quantity).toBe(2.5);
		expect((await send([...initial, { ...edit, key: key(), rev: edit.key }])).status).toBe(409);
		const stale = { ...eat, key: key(), fields: { status: 'skipped' } };
		expect((await send([...batch, stale])).status).toBe(409);
		expect(stock()).toBe(2.5);
		const undo = { ...eat, key: key(), rev: eat.key, itemRev: eat.key, fields: { status: 'planned' } };
		const skip = { ...undo, key: key(), rev: undo.key, fields: { status: 'skipped' } };
		expect((await send([...batch, undo, skip])).status).toBe(200);
		expect(stock()).toBe(4);
		const note = { ...edit, key: key(), rev: done.key, ingredients: [], fields: { ...edit.fields, memo: 'Já está pronta' } };
		expect((await send([...batch, undo, skip, note])).status).toBe(200);
		expect(stock()).toBe(4);
		expect(q("SELECT notes FROM preparations WHERE title='Feijoada offline'")[0].notes).toBe('Já está pronta');
		expect(q("SELECT planned FROM item_stock WHERE name='Feijoada offline'")[0].planned).toBe(0);
	});

	test('offline: preservar a linha de ingrediente e a quantidade real ao mudar o nome', async () => {
		const base = await (await req('/api/offline')).json();
		const send = (/** @type {any[]} */ ops) => fetch(B + '/api/offline', {
			method: 'POST', headers: { cookie, origin: B, 'content-type': 'application/json' },
			body: JSON.stringify({ scope: base.scope, ops })
		});
		const key = () => crypto.randomUUID();
		const item = { key: key(), kind: 'item', action: 'create',
			fields: { name: 'Base dupla', quantity: 3, category: 'outro', location: 'congelador' } };
		const g = { item_id: item.key, units: 1, rev: item.key };
		const prep = { key: key(), kind: 'prep', action: 'create', ingredients: [g, g],
			fields: { date: base.days[0].date, title: 'Teste duplo' } };
		const first = await (await send([item, prep])).json();
		const saved = first.days[0].preparations.find((/** @type {any} */ p) => p.title === prep.fields.title);
		const [a, b] = saved.ingredients;
		expect(a.id).not.toBe(b.id);
		const d = new DatabaseSync(join(DATA, 'marmita.db'));
		try { d.prepare('UPDATE prep_ingredients SET thawed=1 WHERE id=?').run(a.id); }
		finally { d.close(); }
		const current = await (await req('/api/offline')).json();
		const rev = current.days[0].preparations.find((/** @type {any} */ p) => p.id === saved.id).rev;
		const stock = current.items.find((/** @type {any} */ i) => i.id === a.item_id);
		const edit = { ...prep, key: key(), id: saved.id, rev, action: 'edit', ingredients: [{ ...b, rev: stock.rev }] };
		expect((await send([{ ...edit, ingredients: [{ ...b, id: -1, rev: stock.rev }] }])).status).toBe(409);
		const rename = { ...item, key: key(), id: stock.id, rev: stock.rev, action: 'edit', quantityChanged: false,
			fields: { ...item.fields, quantity: 7, name: 'Base simples' } };
		expect((await send([edit, rename])).status).toBe(200);
		expect(q('SELECT id, thawed FROM prep_ingredients WHERE prep_id=?', saved.id)).toEqual([{ id: b.id, thawed: 0 }]);
		expect(q('SELECT quantity FROM items WHERE id=?', stock.id)[0].quantity).toBe(3);
	});

	test('páginas principais respondem sem erros e mostram a versão', async () => {
		const { version } = JSON.parse(await (await import('node:fs/promises')).readFile(join(import.meta.dirname, '..', 'package.json'), 'utf8'));
		for (const p of ['/', '/inventario', '/inventario/novo', '/ideias', '/ideias/nova', '/definicoes']) {
			const r = await req(p);
			expect(r.status, p).toBe(200);
			if (p === '/definicoes' || p === '/') expect(await r.text()).toContain(`v${version}`);
		}
		expect((await req('/inventario/999999')).status).toBe(404);
		expect((await req('/ideias/abc')).status).toBe(404);
	});
});
