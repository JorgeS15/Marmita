import { change, sync, schedule } from './offline-store.js';
import { project } from './offline-plan.js';

const el = id => document.getElementById(id);
const main = document.querySelector('main');
const dialog = el('dialog');
const owner = () => Number(localStorage.getItem('marmita-offline-owner'));
const doses = n => Number(n.toFixed(2)).toLocaleString('pt-PT') + (Math.abs(n) <= 1 ? ' dose' : ' doses');
const label = (values, id) => values.find(x => x.value === id)?.label ?? id;
let stock = location.pathname.startsWith('/inventario');
let state, view, sending = false;
let notice = '';

function node(parent, tag, value) {
	const n = document.createElement(tag);
	if (value != null) n.textContent = value;
	parent.appendChild(n);
	return n;
}

function button(parent, text, click) {
	const b = node(parent, 'button', text);
	b.type = 'button';
	b.onclick = click;
	return b;
}

const statuses = { planned: 'Planeada', eaten: 'Consumida', skipped: 'Não consumida' };

function showPreparation(card, prep) {
	const row = node(card, 'article');
	node(row, 'small', 'Preparação · ' + (prep.status === 'done' ? 'Concluída' : prep.status ? 'Planeada' : prep.detail));
	node(row, 'b', prep.title);
	if (!prep.id) return;
	const person = state.people.find(p => p.id === prep.person_id);
	if (person) node(row, 'small', person.name);
	if (prep.memo) node(row, 'small', prep.memo);
	for (const g of prep.ingredients)
		node(row, 'small', (view.item(g.item_id)?.name ?? g.name) + ' · ' + doses(g.units));
	if (prep.pending) node(row, 'small', 'Por enviar');
	const actions = node(row, 'div');
	actions.className = 'actions';
	button(actions, 'Editar preparação', () => prepare(prep));
	if (prep.status !== 'planned') return;
	button(actions, 'Concluir', () => finishPrep(prep));
	button(actions, 'Planear', () => edit('meal', null, prep.date, null, prep));
	if (!view.linked(prep).length) button(actions, 'Retirar', () => remove('prep', prep));
}

function show() {
	main.replaceChildren();
	if (!state) return;
	el('week').setAttribute('aria-pressed', String(!stock));
	el('stock').setAttribute('aria-pressed', String(stock));
	el('add').textContent = stock ? 'Novo item' : 'Planear refeição';
	el('search').hidden = !stock;
	if (stock) {
		const query = el('search').value.toLowerCase().trim();
		for (const i of view.items) {
			const place = label(state.locations, i.location);
			if (!(i.name + ' ' + place).toLowerCase().includes(query)) continue;
			const card = node(main, 'section');
			node(card, 'h2', place);
			node(card, 'b', i.name);
			node(card, 'small', 'Stock: ' + doses(i.quantity) + ' · Livre: ' + doses(i.quantity - i.planned));
			if (i.best_before) node(card, 'small', 'Consumir até ' + i.best_before.split('-').reverse().join('/'));
			if (i.pending) node(card, 'small', 'Por enviar');
			const actions = node(card, 'div');
			actions.className = 'actions';
			button(actions, 'Editar', () => edit('item', i));
			button(actions, 'Planear', () => edit('meal', null, null, i));
			if (!i.planned) button(actions, 'Arquivar', () => remove('item', i));
		}
		if (!main.children.length) node(main, 'section', 'Sem itens para mostrar.');
	} else for (const day of state.days) {
		const card = node(main, 'section');
		node(card, 'h2', day.label);
		const order = m => state.slots.findIndex(s => s.value === m.slot);
		const meals = view.meals.filter(m => m.date === day.date).sort((a, b) => order(a) - order(b));
		const preparations = view.preps.filter(p => p.date === day.date || (!p.id && day.preparations.includes(p)));
		if (!meals.length && !preparations.length) node(card, 'small', 'Sem refeições planeadas');
		for (const m of meals) {
			const row = node(card, 'article');
			node(row, 'small', m.slot ? label(state.slots, m.slot) : m.label);
			node(row, 'b', m.title);
			node(row, 'small', [state.people.find(p => p.id === m.person_id)?.name, doses(m.units),
				statuses[m.status], m.pending && 'Por enviar'].filter(Boolean).join(' · '));
			const actions = node(row, 'div');
			actions.className = 'actions';
			if (m.item_id && !view.item(m.item_id) && state.consumptions) {
				node(row, 'small', 'Item indisponível. Reativa o item no inventário e sincroniza para alterar o consumo.');
				if (m.status === 'planned') button(actions, 'Retirar', () => remove('meal', m));
			} else if (m.status === 'planned') {
				if (state.consumptions) {
					button(actions, 'Consumida', () => mark(m, 'eaten')).className = 'primary';
					button(actions, 'Não consumida', () => mark(m, 'skipped'));
				}
				button(actions, 'Editar', () => edit('meal', m));
				button(actions, 'Retirar', () => remove('meal', m));
			} else if (state.consumptions) button(actions, 'Voltar ao plano', () => mark(m, 'planned'));
		}
		for (const prep of preparations) showPreparation(card, prep);
		const add = node(card, 'div');
		add.className = 'actions';
		button(add, '+ Refeição', () => edit('meal', null, day.date));
		if (state.consumptions) button(add, '+ Preparação', () => prepare(null, day.date));
	}
}

function field(name, title, value, options = null, type = 'text') {
	const holder = node(el('fields'), 'label', title);
	const control = node(holder, options ? 'select' : 'input');
	control.name = name;
	if (options) for (const o of options) node(control, 'option', o.label).value = o.value;
	else {
		control.type = type;
		control.maxLength = 100;
		control.required = type !== 'date';
	}
	control.value = value ?? '';
	return control;
}

async function mark(meal, status) {
	if (state.conflict) { el('problem').scrollIntoView(); return; }
	const item = view.item(meal.item_id);
	if (status === 'eaten' && item && item.quantity < meal.units &&
		!confirm('Só há ' + doses(item.quantity) + ' em stock. Confirmar e descontar apenas o disponível?')) return;
	try {
		await queue(state, { kind: 'meal', id: meal.id, rev: meal.rev, action: 'status',
			itemRev: item?.rev, fields: { status, title: meal.title } });
		await load();
		send();
	} catch (error) { el('notice').textContent = error.message; }
}

function amount(input) {
	const raw = input.value.trim().replace(',', '.');
	if (!/^\d+(\.\d{1,2})?$/.test(raw) || +raw < 0.1 || +raw > 999)
		throw Error('Indica entre 0,1 e 999 doses, com até duas casas decimais.');
	return +raw;
}

function prepDialog(title, build) {
	if (state.conflict) { el('problem').scrollIntoView(); return; }
	const original = state;
	el('fields').replaceChildren();
	el('error').textContent = '';
	el('heading').textContent = title;
	const read = build();
	el('form').onsubmit = async event => {
		event.preventDefault();
		try {
			await queue(original, { kind: 'prep', ...read() });
			dialog.close();
			await load();
			send();
		} catch (error) { el('error').textContent = error.message; }
	};
	dialog.showModal();
}

function prepare(prep, day) {
	prepDialog(prep ? 'Editar preparação' : 'Nova preparação', () => {
		const title = field('title', 'Preparação', prep?.title);
		const date = field('date', 'Dia', prep?.date ?? day, state.days.map(d => ({ value: d.date, label: d.label })));
		const person = field('person_id', 'Pessoa', prep?.person_id ?? '', [{ label: 'Todos', value: '' },
			...state.people.map(p => ({ label: p.name, value: p.id }))]);
		const memo = node(node(el('fields'), 'label', 'Notas'), 'textarea');
		memo.name = 'memo';
		memo.maxLength = 2000;
		memo.value = prep?.memo ?? '';
		const list = node(el('fields'), 'div');
		const rows = new Map();
		function add(g) {
			const container = node(list, 'article');
			const select = node(node(container, 'label', 'Ingrediente'), 'select');
			for (const i of view.items) {
				const name = i.name + ' · ' + label(state.locations, i.location) + ' · ' + doses(i.quantity - i.planned) + ' livres';
				node(select, 'option', name).value = i.id;
			}
			if (g) select.value = g.item_id;
			const qty = node(node(container, 'label', 'Doses do ingrediente'), 'input');
			qty.value = g?.units ?? 1;
			qty.inputMode = 'decimal';
			rows.set(container, { select, qty, original: g });
			button(container, 'Remover ingrediente', () => { rows.delete(container); container.remove(); });
		}
		if (prep?.status === 'done') {
			node(list, 'small', 'Preparação concluída. A edição não altera as doses nem os ingredientes já descontados.');
		} else {
			for (const g of prep?.ingredients ?? []) add(g);
			if (view.items.length) button(el('fields'), '+ Ingrediente', () => add());
		}
		return () => {
			if (!title.value.trim()) throw Error('Indica o nome da preparação.');
			if (rows.size > 200) throw Error('Máximo de 200 ingredientes.');
			const used = new Map();
			const ingredients = Array.from(rows.values(), ({ select, qty, original }) => {
				const i = view.items.find(i => String(i.id) === select.value);
				if (!i) throw Error('Escolhe um ingrediente disponível.');
				const units = amount(qty);
				const was = (prep?.ingredients ?? []).filter(g => g.item_id === i.id).reduce((n,g) => n + g.units, 0);
				const total = (used.get(i.id) ?? 0) + units;
				if (total > was + Math.max(0, i.quantity - i.planned) + 1e-8)
					throw Error('Não há doses livres suficientes de ' + i.name + '.');
				used.set(i.id, total);
				const same = original?.item_id === i.id;
				return { id: same ? original.id : null, item_id: i.id, units, rev: i.rev, name: i.name,
					thawed: same ? original.thawed : 0 };
			});
			return { action: prep ? 'edit' : 'create', id: prep?.id, rev: prep?.rev, ingredients,
				linked: prep ? view.linked(prep).map(m => ({ id: m.id, rev: m.rev })) : [],
				fields: { date: date.value, title: title.value.trim(), person_id: Number(person.value) || null, memo: memo.value.trim() } };
		};
	});
}

function finishPrep(prep) {
	prepDialog('Concluir preparação', () => {
		node(el('fields'), 'p', prep.title + ' · Os ingredientes serão descontados. Para dividir por vários locais, usa a app com ligação.');
		const target = field('target', 'Destino', 'stock', [
			{ value: 'stock', label: 'Guardar no inventário' }, { value: 'none', label: 'Sem entrada no inventário' }
		]);
		const name = field('name', 'Nome', prep.title);
		const category = field('category', 'Categoria', 'outro', state.categories);
		const location = field('location', 'Local', 'frigorifico', state.locations);
		const qty = field('units', 'Doses preparadas', 1);
		qty.inputMode = 'decimal';
		const stored = field('stored_on', 'Data', prep.date, null, 'date');
		stored.required = true;
		const until = field('best_before', 'Consumir até', '', null, 'date');
		target.onchange = () => {
			for (const input of [name, category, location, qty, stored, until])
				input.disabled = input.parentElement.hidden = target.value === 'none';
		};
		return () => {
			const none = target.value === 'none';
			if (!none && !name.value.trim()) throw Error('Indica o nome.');
			// A colação NOCASE do SQLite só ignora diferenças maiúscula/minúscula em ASCII.
			const fold = s => s.replace(/[A-Z]/g, c => c.toLowerCase());
			const matches = view.items.filter(i => !none && i.location === location.value && fold(i.name) === fold(name.value.trim()));
			const output = matches.reduce((last, i) => !last || typeof i.id === 'string' || i.id > last.id ? i : last, null);
			const partial = prep.ingredients.some(g => {
				const needed = prep.ingredients.filter(x => x.item_id === g.item_id).reduce((n, x) => n + x.units, 0);
				return needed > (view.item(g.item_id)?.quantity ?? 0) + 1e-8;
			});
			if (partial && !confirm('Faltam ingredientes. Descontar apenas o disponível?')) throw Error('Revê os ingredientes.');
			const consumed = prep.ingredients.filter(g => g.item_id === output?.id).reduce((n,g) => n + g.units, 0);
			if (!none && Math.max(0, (output?.quantity ?? 0) - consumed) + amount(qty) > 999 + 1e-8) throw Error('O destino excederia 999 doses.');
			return { action: 'complete', id: prep.id, rev: prep.rev, itemRev: output?.rev, outputId: output?.id,
				linked: view.linked(prep).map(m => ({ id: m.id, rev: m.rev })),
				ingredients: prep.ingredients.map(g => ({ ...g, rev: view.item(g.item_id)?.rev })),
				fields: { partial: Number(partial), title: prep.title, target: target.value, name: name.value.trim(), category: category.value,
					location: location.value, units: none ? 0 : amount(qty), stored_on: none ? prep.date : stored.value,
					best_before: none ? '' : until.value } };
		};
	});
}

function edit(kind, row = null, day = null, picked = null, prep = null) {
	if (state.conflict) { el('problem').scrollIntoView(); return; }
	const original = state;
	el('fields').replaceChildren();
	el('error').textContent = '';
	const item = kind === 'item';
	el('heading').textContent = item ? (row ? 'Editar item' : 'Novo item') : (row ? 'Editar refeição' : 'Planear refeição');
	if (item) {
		field('name', 'Nome', row?.name);
		field('category', 'Categoria', row?.category ?? 'outro', state.categories);
		field('location', 'Local', row?.location ?? 'congelador', state.locations);
		field('quantity', 'Doses em stock', row?.quantity ?? 1).inputMode = 'decimal';
		field('stored_on', 'Data de congelação', row?.stored_on, null, 'date');
		field('best_before', 'Consumir até', row?.best_before, null, 'date');
	} else {
		field('date', 'Dia', row?.date ?? day ?? state.today, state.days.map(d => ({ label: d.label, value: d.date })));
		field('slot', 'Refeição', row?.slot ?? 'almoco', state.slots);
		const choice = field('item_id', 'Do inventário', row?.item_id ?? picked?.id ?? '',
			[{ label: 'Texto livre', value: '' }, ...view.items.map(i => ({
				value: i.id, label: i.name + ' · ' + label(state.locations, i.location) + ' · ' + doses(i.quantity - i.planned)
			}))]);
		if (row || prep) {
			choice.disabled = true;
			choice.parentElement.hidden = true;
			if (prep || row.item_id || row.prep_id) node(el('fields'), 'b', prep?.title ?? row.title);
		}
		const title = field('title', 'O que vais comer?', row?.title);
		choice.onchange = () => {
			title.disabled = !!(choice.value || row?.item_id || row?.prep_id || prep);
			title.parentElement.hidden = title.disabled;
		};
		choice.onchange();
		field('units', 'Doses', row?.units ?? 1).inputMode = 'decimal';
		field('person_id', 'Pessoa', row?.person_id ?? '', [{ label: 'Todos', value: '' },
			...state.people.map(p => ({ label: p.name, value: p.id }))]);
	}
	el('form').onsubmit = async event => {
		event.preventDefault();
		const f = Object.fromEntries(new FormData(el('form')));
		const amount = String(item ? f.quantity : f.units).trim().replace(',', '.');
		const n = Number(amount);
		try {
			if (!/^\d+(\.\d{1,2})?$/.test(amount) || n < (item ? 0 : 0.1) || n > (item ? Math.max(999, row?.quantity ?? 0) : 99))
				throw Error('Verifica as doses. Usa até duas casas decimais.');
			let selected;
			if (item) {
				f.name = f.name.trim();
				if (!f.name) throw Error('Indica o nome.');
				f.quantity = n;
				if (row && n < row.quantity && n < row.planned) throw Error('Há mais doses reservadas do que o novo stock.');
			} else {
				f.item_id = row ? row.item_id : view.items.find(i => String(i.id) === f.item_id)?.id ?? null;
				selected = view.item(f.item_id);
				f.units = n;
				f.person_id = Number(f.person_id) || null;
				f.prep_id = prep?.id ?? row?.prep_id ?? null;
				f.title = prep?.title ?? selected?.name ?? (row?.prep_id ? row.title : f.title?.trim());
				if (!f.title && !row?.item_id) throw Error('Indica a refeição.');
				if (selected && n > (row?.units ?? 0) && n - (row?.units ?? 0) > selected.quantity - selected.planned + 1e-8)
					throw Error('Não há doses livres suficientes.');
			}
			await queue(original, { kind, id: row?.id, rev: row?.rev, itemRev: selected?.rev, prepRev: prep?.rev,
				quantityChanged: item && row ? n !== row.quantity : undefined,
				action: row ? 'edit' : 'create', fields: f });
			dialog.close();
			if (!row && item) el('search').value = '';
			if (picked) stock = false;
			await load();
			send();
		} catch (error) { el('error').textContent = error.message; }
	};
	dialog.showModal();
}

async function queue(original, op) {
	await change(current => {
		if (!current || current.stamp !== original.stamp) throw Error('A cópia mudou. Fecha e volta a abrir o formulário.');
		if (current.ops.length >= 500) throw Error('Sincroniza as alterações antes de continuar.');
		current.ops.push({ ...op, key: crypto.randomUUID() });
		if (new Blob([JSON.stringify(current.ops)]).size > 480000)
			throw Error('A fila está cheia. Sincroniza antes de continuar.');
		return current;
	});
	notice = '';
	void schedule();
}

async function remove(kind, row) {
	if (state.conflict) { el('problem').scrollIntoView(); return; }
	if (!confirm(kind === 'item' ? 'Arquivar ' + row.name + '?' : 'Retirar ' + row.title + ' do plano?')) return;
	try {
		await queue(state, { kind, action: 'remove', id: row.id, rev: row.rev, fields: {} });
		await load();
		send();
	} catch (error) { el('notice').textContent = error.message; }
}

function describe(fields) {
	return [fields.name || fields.title, statuses[fields.status], fields.date, label(state.slots, fields.slot),
		label(state.locations, fields.location), label(state.categories, fields.category),
		fields.best_before, fields.stored_on, state.people.find(p => p.id === fields.person_id)?.name,
		fields.quantity != null ? doses(fields.quantity) : fields.units ? doses(fields.units) : ''].filter(Boolean).join(' · ');
}

function problem() {
	const box = el('problem');
	box.replaceChildren();
	const conflict = state?.conflict;
	box.hidden = !conflict;
	if (!conflict) return;
	const op = state.ops.find(o => o.key === conflict.key);
	node(box, 'h2', 'Alteração por resolver');
	node(box, 'p', conflict.message);
	node(box, 'p', 'Neste dispositivo: ' + (op.action === 'remove' ?
		(op.kind === 'item' ? 'Arquivar item' : 'Retirar refeição') : describe(op.fields)));
	if (conflict.current) {
		node(box, 'p', 'Servidor: ' + describe(conflict.current));
		button(box, 'Aplicar a minha alteração', () => resolveConflict(true));
	}
	button(box, 'Descartar esta alteração', () => resolveConflict(false));
}

async function resolveConflict(keep) {
	const original = state;
	const { key, current } = original.conflict;
	const drop = new Set([key]);
	for (const op of original.ops) {
		const refs = [op.rev, op.id, op.itemRev, op.fields.item_id, op.prepRev, op.fields.prep_id, op.outputId,
			...(op.ingredients ?? []).flatMap(g => [g.rev, g.item_id]), ...(op.linked ?? []).flatMap(m => [m.id, m.rev])];
		if (refs.some(value => drop.has(value) || drop.has(String(value).split(':')[0]))) drop.add(op.key);
	}
	if (!confirm(keep ? 'Substituir os campos deste registo no servidor?' :
		'Descartar ' + drop.size + ' alteração(ões), incluindo as que dependem desta?')) return;
	await change(now => {
		if (now?.stamp !== original.stamp) return;
		if (keep) now.ops.find(op => op.key === key).rev = current.rev;
		else {
			now.ops = now.ops.filter(op => !drop.has(op.key));
			if (!now.ops.length) now.refresh = true;
		}
		delete now.conflict;
		return now;
	});
	void schedule();
	await load();
	send();
}

async function load() {
	try {
		state = await change();
		if (state?.owner !== owner()) state = null;
	} catch { state = null; }
	el('controls').hidden = !state;
	if (state?.ops.length || state?.refresh) {
		if (notice === 'Sincronizado.') notice = '';
	}
	el('notice').textContent = notice;
	problem();
	if (!state) {
		dialog.close();
		main.replaceChildren();
		el('info').textContent = 'Liga-te ao servidor e ativa o modo offline nas Definições deste dispositivo.';
		return;
	}
	view = project(state);
	if (!state.consumptions) el('notice').textContent = 'Sincroniza a cópia com a versão 1.19.0 para editar preparações e confirmar consumos.';
	el('info').textContent = 'Última cópia: ' + new Date(state.saved).toLocaleString('pt-PT') +
		(state.refresh && !state.ops.length ? ' · Atualização da cópia pendente' : state.ops.length ? ' · Por enviar: ' + state.ops.length : ' · Sem alterações pendentes');
	show();
}

async function send(force = false) {
	if (sending || dialog.open || !state || state.conflict || (!force && !state.ops.length && !state.refresh)) return;
	sending = true;
	el('sync').disabled = true;
	try {
		const result = await sync(state.owner);
		notice = result === 'account' ? 'Inicia sessão novamente na mesma conta para recuperar as alterações.' :
			result === 'retry' ? 'Sem confirmação do servidor. Vamos tentar novamente.' :
			result === 'ok' ? 'Sincronizado.' : '';
	} catch { notice = 'Não foi possível sincronizar. Tenta novamente.'; }
	finally {
		sending = false;
		el('sync').disabled = false;
		await load();
	}
}

el('retry').onclick = () => location.replace('/');
el('cancel').onclick = () => dialog.close();
el('week').onclick = () => { stock = false; show(); };
el('stock').onclick = () => { stock = true; show(); };
el('search').oninput = show;
el('add').onclick = () => edit(stock ? 'item' : 'meal');
el('sync').onclick = () => send(true);
const resume = async () => { await load(); await send(); };
addEventListener('pageshow', resume);
addEventListener('online', resume);
addEventListener('storage', resume);
navigator.serviceWorker?.addEventListener('message', resume);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
setInterval(() => { if (!document.hidden && !dialog.open) resume(); }, 20000);
