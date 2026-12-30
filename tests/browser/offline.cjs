// Executar com node tests/browser/offline.cjs depois de npm run build.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const root = 'http://127.0.0.1:15517';
const dir = mkdtempSync(join(tmpdir(), 'marmita-e2e-'));

async function run() {
	const server = spawn(process.execPath, ['build'], {
		env: { ...process.env, HOST: '127.0.0.1', PORT: '15517', ORIGIN: root, DATA_DIR: dir, BACKUP_KEEP: '0' },
		windowsHide: true
	});
	const stopped = new Promise(resolve => server.once('exit', resolve));
	server.stderr.pipe(process.stderr);
	let browser;
	try {
		await new Promise((resolve, reject) => {
			const timeout = setTimeout(() => reject(Error('Servidor indisponível')), 15000);
			server.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
		});
		browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
		const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
		const p = await ctx.newPage();
		p.setDefaultTimeout(15000);
		const errors = [];
		p.on('pageerror', e => errors.push(e.message));
		p.on('dialog', d => d.accept());
		// Isolar o envio em primeiro plano, incluindo navegadores sem Background Sync.
		await ctx.addInitScript(() => {
			if (window.SyncManager) SyncManager.prototype.register = async () => {};
		});
		const post = async (path, form) => {
			const r = await ctx.request.post(root + path, { form, headers: { origin: root, accept: 'text/html' }, maxRedirects: 0 });
			assert.equal(r.status(), 303);
		};
		const click = name => p.getByRole('button', { name, exact: true }).first().click();
		const fill = (name, value) => p.locator('[name=' + name + ']').fill(value);
		const pending = n => p.getByText('Por enviar: ' + n).first().waitFor();
		const synced = () => p.getByText(/Sem alterações pendentes/).waitFor();
		const read = async () => (await ctx.request.get(root + '/api/offline')).json();
		const soup = { name: 'Sopa', category: 'sopa', location: 'congelador', quantity: '2', stored_on: '', best_before: '', notes: '' };
		await post('/setup', { username: 'demo', display_name: 'Demo', password: 'local-only-321', password_confirm: 'local-only-321' });
		await post('/inventario/novo', soup);
		await p.goto(root + '/health');
		await p.evaluate(async () => { await caches.open('other-app'); await caches.open('marmita-old'); });
		await p.goto(root + '/definicoes');
		await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
		await p.waitForFunction(async () => !(await caches.has('marmita-old')));
		assert.equal(await p.evaluate(() => caches.has('other-app')), true);
		await click('Ativar neste dispositivo');
		await p.getByText('Cópia atualizada neste dispositivo.').waitFor();
		await ctx.setOffline(true);
		await p.goto(root + '/inventario');
		await p.getByText('Sopa', { exact: true }).waitFor();

		// Conflito com outro dispositivo. Descartar a última operação deve renovar a base.
		await click('Editar');
		await fill('quantity', '7');
		await click('Guardar');
		await pending(1);
		await post('/inventario/1?/save', { ...soup, quantity: '5', quantity_original: '2' });
		await ctx.setOffline(false);
		await click('Descartar esta alteração');
		await p.getByText(/Stock: 5/).waitFor();
		await synced();

		// Editar enquanto a resposta anterior está em trânsito.
		let release;
		const gate = new Promise(resolve => { release = resolve; });
		await p.route('**/api/offline', async route => {
			const response = await route.fetch();
			await gate;
			await route.fulfill({ response });
		}, { times: 1 });
		const started = p.waitForRequest(root + '/api/offline');
		await click('Sincronizar');
		await started;
		await click('Editar');
		await fill('quantity', '4');
		await click('Guardar');
		await pending(1);
		release();
		await synced();
		assert.equal((await read()).items[0].quantity, 4);

		// Duas refeições criadas em ordem inversa, mas só uma dose produzida.
		await ctx.setOffline(true);
		await click('Semana');
		await click('+ Preparação');
		await fill('title', 'Arroz');
		await click('Guardar');
		await pending(1);
		for (const [k, slot] of ['jantar', 'almoco'].entries()) {
			await click('Planear');
			await p.locator('[name=slot]').selectOption(slot);
			await click('Guardar');
			await pending(k + 2);
		}
		await click('Consumida');
		await pending(4);
		await click('Consumida');
		await pending(5);
		await click('Concluir');
		await click('Guardar');
		await pending(6);
		await p.getByRole('button', { name: 'Voltar ao plano' }).last().click();
		await pending(7);
		await p.reload();
		await pending(7);
		const rice = p.locator('main section').filter({ hasText: 'Arroz' });
		assert.match(await rice.innerText(), /Stock: 0 dose/);
		await rice.getByText('Editar').click();
		await fill('name', 'Arroz novo');
		await click('Guardar');
		await pending(8);
		await ctx.setOffline(false);
		await synced();
		const data = await read();
		assert.equal(data.items.find(i => i.name === 'Arroz novo').quantity, 0);
		assert.deepEqual(data.days[0].meals.map(m => m.deducted), [1, 0]);

		// Não criar operações impossíveis de enviar para um item arquivado.
		await ctx.setOffline(true);
		await click('Semana');
		await click('Consumida');
		await pending(1);
		await click('Inventário');
		await rice.getByText('Arquivar').click();
		await pending(2);
		await ctx.setOffline(false);
		await synced();
		await ctx.setOffline(true);
		await click('Semana');
		await p.getByText(/Reativa o item/).first().waitFor();
		assert.equal(await p.getByText('Voltar ao plano').count(), 0);
		// A gravação online deve conservar edições de campos diferentes e rejeitar conflitos.
		await ctx.setOffline(false);
		const day = data.days[0].date;
		await post('/?/prepAdd', { date: day, w: day, title: 'Rascunho' });
		const draft = async () => (await read()).days[0].preparations.find(m => m.status === 'planned');
		const url = root + '/?w=' + day + '&preparacao=' + (await draft()).id;
		const open = async () => {
			const tab = await ctx.newPage();
			tab.on('pageerror', e => errors.push(e.message));
			await tab.goto(url);
			await tab.waitForFunction(() => document.body.style.overflow === 'hidden');
			return tab;
		};
		const first = await open(), second = await open();
		await second.locator('[role=dialog]').focus();
		for (const key of ['Shift+Tab', ...Array(24).fill('Tab')]) {
			await second.keyboard.press(key);
			assert.ok(await second.evaluate(() => !!document.activeElement.closest('[role=dialog]')));
		}
		await first.locator('textarea[name=notes]').fill('Guardar esta nota');
		await first.locator('.save-status .ok').waitFor();
		await second.locator('form:has(textarea[name=notes]) input[name=title]').fill('Revisto');
		await second.locator('.save-status .ok').waitFor();
		assert.equal((await draft()).memo, 'Guardar esta nota');
		assert.equal((await draft()).title, 'Revisto');
		await second.locator('textarea[name=notes]').fill('Concorrente');
		await second.locator('.save-status .err').waitFor();
		assert.equal((await draft()).memo, 'Guardar esta nota');
		const session = await ctx.cookies();
		await ctx.clearCookies();
		await first.locator('textarea[name=notes]').fill('Sessão expirada');
		await first.locator('.save-status .err').waitFor();
		assert.equal(await first.locator('textarea[name=notes]').inputValue(), 'Sessão expirada');
		await ctx.addCookies(session);
		await first.getByText('Tentar guardar novamente').click();
		await first.locator('.save-status .ok').waitFor();
		assert.equal((await draft()).memo, 'Sessão expirada');
		assert.equal((await draft()).title, 'Revisto');
		assert.deepEqual(errors, []);
		console.log('OK: conflito, edição concorrente, consumos, reposição, arquivo');
	} finally {
		await browser?.close();
		server.kill();
		await stopped;
		rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
	}
}

run().catch(error => { console.error(error); process.exitCode = 1; });
