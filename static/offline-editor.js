import { change, sync, schedule } from './offline-store.js';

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

// A base é imutável. Aplicar a fila à cópia permite recuperar após fechar o navegador.
function project(base) {
	const items = base.items.map(i => ({ ...i, location: i.place }));
	const meals = base.days.flatMap(d => d.meals.map(m => ({ ...m })));
	const item = id => items.find(i => i.id === id);
	const reserve = (meal, sign) => {
		const i = item(meal.item_id);
		if (i) i.planned = Math.round((i.planned + sign * meal.units) * 100) / 100;
	};
	for (const op of base.ops) {
		const rows = op.kind === 'item' ? items : meals;
		const old = rows.find(row => row.id === op.id);
		if (old && op.kind === 'meal') reserve(old, -1);
		if (op.action === 'remove') {
			if (old) rows.splice(rows.indexOf(old), 1);
			continue;
		}
		const row = old ?? { id: op.key, planned: 0, status: 'planned' };
		Object.assign(row, op.fields, { rev: op.key, pending: true });
		if (!old) rows.push(row);
		if (op.kind === 'meal') reserve(row, 1);
	}
	for (const meal of meals) {
		if (item(meal.item_id)) meal.title = item(meal.item_id).name;
	}
	return { items, meals, item };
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
		if (!meals.length && !day.preparations.length) node(card, 'small', 'Sem refeições planeadas');
		for (const m of meals.concat(day.preparations)) {
			const row = node(card, 'article');
			node(row, 'small', m.slot ? label(state.slots, m.slot) : m.label);
			node(row, 'b', m.title);
			if (m.status !== 'planned') { node(row, 'small', m.detail); continue; }
			node(row, 'small', [state.people.find(p => p.id === m.person_id)?.name, doses(m.units),
				m.pending ? 'Por enviar' : 'Planeada'].filter(Boolean).join(' · '));
			const actions = node(row, 'div');
			actions.className = 'actions';
			button(actions, 'Editar', () => edit('meal', m));
			button(actions, 'Retirar', () => remove('meal', m));
		}
		button(card, '+ Refeição', () => edit('meal', null, day.date));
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

function edit(kind, row = null, day = null, picked = null) {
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
		if (row) {
			choice.disabled = true;
			choice.parentElement.hidden = true;
			if (row.item_id || row.prep_id) node(el('fields'), 'b', row.title);
		}
		const title = field('title', 'O que vais comer?', row?.title);
		choice.onchange = () => {
			title.disabled = !!(choice.value || row?.item_id || row?.prep_id);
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
			if (!/^\d+(\.\d{1,2})?$/.test(amount) || n < (item ? 0 : 0.1) || n > (item ? 999 : 99))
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
				f.title = selected?.name ?? (row?.prep_id ? row.title : f.title?.trim());
				if (!f.title && !row?.item_id) throw Error('Indica a refeição.');
				if (selected && n > (row?.units ?? 0) && n - (row?.units ?? 0) > selected.quantity - selected.planned + 1e-8)
					throw Error('Não há doses livres suficientes.');
			}
			await queue(original, { kind, id: row?.id, rev: row?.rev, itemRev: selected?.rev,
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
	return [fields.name || fields.title, fields.date, label(state.slots, fields.slot),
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
		if ([op.rev, op.id, op.itemRev, op.fields.item_id].some(value => drop.has(value))) drop.add(op.key);
	}
	if (!confirm(keep ? 'Substituir os campos deste registo no servidor?' :
		'Descartar ' + drop.size + ' alteração(ões), incluindo as que dependem desta?')) return;
	await change(now => {
		if (now?.stamp !== original.stamp) return;
		if (keep) now.ops.find(op => op.key === key).rev = current.rev;
		else now.ops = now.ops.filter(op => !drop.has(op.key));
		delete now.conflict;
		return now;
	});
	await load();
	send();
}

async function load() {
	try {
		state = await change();
		if (state?.owner !== owner()) state = null;
	} catch { state = null; }
	el('controls').hidden = !state;
	el('notice').textContent = notice;
	problem();
	if (!state) {
		dialog.close();
		main.replaceChildren();
		el('info').textContent = 'Liga-te ao servidor e ativa o modo offline nas Definições deste dispositivo.';
		return;
	}
	view = project(state);
	el('info').textContent = 'Última cópia: ' + new Date(state.saved).toLocaleString('pt-PT') +
		(state.ops.length ? ' · Por enviar: ' + state.ops.length : ' · Sem alterações pendentes');
	show();
}

async function send(force = false) {
	if (sending || dialog.open || !state || state.conflict || (!force && !state.ops.length)) return;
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
