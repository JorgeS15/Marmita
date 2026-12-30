import { createHash } from 'node:crypto';
import { db, transaction } from './db.js';
import { getItem, createItem, updateItem, setArchived } from './items.js';
import { getEntry, addEntry, moveEntry, updateEntry, removeEntry, setStatus } from './plan.js';
import { getPreparation, addPreparation, updatePreparation, removePreparation, completePreparation,
	listIngredients, listPrepMeals, addIngredient, removeIngredient } from './preparations.js';
import { parseItem } from './item-form.js';
import { ValidationError, date, oneOf, num, text } from './validate.js';
import { SLOT_VALUES, CATEGORIES, LOCATIONS } from '$lib/constants.js';

/** @param {number} user */
export function account(user) {
	const d = db();
	const select = d.prepare('SELECT scope FROM offline_accounts WHERE user_id = ?');
	const existing = select.get(user);
	if (existing) return String(existing.scope);
	d.prepare('INSERT OR IGNORE INTO offline_accounts(user_id) VALUES (?)').run(user);
	return String(select.get(user)?.scope);
}

/** @param {string} kind @param {number} id */
export function revision(kind, id) {
	return db().prepare('SELECT revision FROM offline_revisions WHERE kind = ? AND row_id = ?')
		.get(kind, id)?.revision ?? null;
}

export class Conflict extends Error {
	/** @param {string} message @param {string} key @param {any} [current] */
	constructor(message, key, current = null) {
		super(message);
		this.key = key;
		this.current = current;
	}
}

/** @param {unknown} value @param {string} [message] @returns {asserts value} */
function check(value, message = 'Alteração inválida.') {
	if (!value) throw new ValidationError(message);
}

/** Uma revisão local pode referir um efeito secundário de um consumo ou de uma preparação.
 * @param {Map<string,any>} refs @param {any} token @param {string} kind @param {number} id */
function expectedRev(refs, token, kind, id) {
	const ref = refs.get(token);
	if (!ref) return token;
	return ref.kind === kind && ref.id === id ? ref.rev : ref.effects[kind + ':' + id];
}

/** @param {any} op @param {number} user @param {Map<string,any>} refs @param {Record<string,any>} effects */
function apply(op, user, refs, effects) {
	const { key, kind, action, fields } = op;
	check(['item', 'meal', 'prep'].includes(kind));
	check(['create', 'edit', 'remove'].includes(action) ||
		(kind === 'meal' && action === 'status') || (kind === 'prep' && action === 'complete'));
	check(fields && typeof fields === 'object' && !Array.isArray(fields));
	const create = action === 'create';
	const remove = action === 'remove';
	const resolve = (/** @type {any} */ value, /** @type {string} */ type) => {
		const ref = refs.get(value);
		const id = ref?.kind === type ? ref.id : value;
		check(Number.isSafeInteger(id) && id > 0);
		return id;
	};
	const id = create ? 0 : resolve(op.id, kind);
	const rev = create ? null : revision(kind, id);
	if (!create && !rev) throw new Conflict('O registo já não existe.', key);
	const expected = expectedRev(refs, op.rev, kind, id);
	const form = new FormData();
	for (const [k,v] of Object.entries(fields)) {
		check(v == null || typeof v === 'string' || typeof v === 'number');
		if (v != null) form.set(k, String(v));
	}
	if (kind === 'item') {
		const item = create ? null : getItem(id);
		if (!create && (!item || item.archived)) throw new Conflict('O item já não está ativo.', key);
		if (item && expected !== rev)
			throw new Conflict('O inventário mudou noutro dispositivo.', key, {
				rev, name: item.name, quantity: item.quantity, location: item.location,
				category: item.category, best_before: item.best_before, stored_on: item.stored_on
			});
		if (remove) {
			if (item?.planned) throw new Conflict('Há refeições planeadas com este item.', key);
			setArchived(id, true, user);
			return id;
		}
		const input = parseItem(form, item?.quantity);
		if (create) return createItem(input, user);
		if (item && op.quantityChanged === false) input.quantity = item.quantity;
		if (item && input.quantity < item.quantity && input.quantity < item.planned)
			throw new Conflict('Já há mais doses reservadas do que o novo stock.', key);
		updateItem(id, { ...input, notes: item?.notes ?? '' }, user);
		return id;
	}
	const person = fields.person_id == null ? null : resolve(fields.person_id, 'person');
	if (person && !db().prepare('SELECT 1 FROM users WHERE id=?').get(person))
		throw new Conflict('Essa pessoa já não existe.', key);
	if (kind === 'prep') {
		const prep = create ? null : getPreparation(id);
		if (!create && (!prep || rev !== expected || (prep.status !== 'planned' && action !== 'edit')))
			throw new Conflict('A preparação ou os ingredientes mudaram. Confirma a versão no servidor.', key);
		const linked = create ? [] : listPrepMeals([id]);
		if (remove) {
			if (linked.length) throw new Conflict('Retira primeiro as refeições ligadas a esta preparação.', key);
			removePreparation(id);
			return id;
		}
		const previous = create ? [] : listIngredients([id]);
		const closing = action === 'complete';
		const rename = prep && !closing && prep.title !== String(fields.title ?? '').trim();
		// Um novo título pode mudar a revisão das refeições ligadas. Validar as
		// revisões antigas antes de atribuir novas, incluindo refeições de outra semana.
		if (closing || rename) {
			check(Array.isArray(op.linked));
			const links = new Map(op.linked.map((/** @type {any} */ m) => [resolve(m?.id, 'meal'), m.rev]));
			if (links.size !== linked.length || linked.some(m =>
				revision('meal', m.id) !== expectedRev(refs, links.get(m.id), 'meal', m.id)))
				throw new Conflict('As refeições ligadas à preparação mudaram.', key);
		}
		let createdId;
		if (!closing) {
			const day = date(form, 'date', { required: true, label: 'Dia' });
			check(day);
			const values = { date: day, title: text(form, 'title', { required: true, max: 100 }),
				notes: text(form, 'memo', { max: 2000, label: 'Notas' }), person_id: person };
			if (prep) {
				updatePreparation(id, values, user);
				if (rename) for (const m of linked) effects['meal:' + m.id] = revision('meal', m.id);
				if (prep.status === 'done') return id;
			} else {
				createdId = addPreparation(values, user);
			}
		}
		check(Array.isArray(op.ingredients) && op.ingredients.length <= 200, 'Lista de ingredientes inválida.');
		const ingredients = op.ingredients.map((/** @type {any} */ g) => {
			const itemId = resolve(g?.item_id, 'item');
			const item = getItem(itemId);
			if (!item || item.archived || revision('item', itemId) !== expectedRev(refs, g.rev, 'item', itemId))
				throw new Conflict('O stock de um ingrediente mudou. Revê a preparação.', key);
			const input = new FormData();
			input.set('units', String(g.units));
			return { line: g.id, itemId, units: num(input, 'units', { min: 0.1, max: 999, label: 'Doses' }) };
		});
		if (action === 'complete') {
			const unmatched = [...previous];
			for (const g of ingredients) {
				const at = unmatched.findIndex(old => old.item_id === g.itemId && old.units === g.units);
				check(at >= 0, 'Os ingredientes mudaram.');
				unmatched.splice(at, 1);
			}
			check(!unmatched.length, 'Os ingredientes mudaram.');
			check(fields.target === 'stock' || fields.target === 'none');
			const none = fields.target === 'none';
			const name = text(form, 'name', { required: !none, max: 100, label: 'Nome' });
			const location = oneOf(form, 'location', LOCATIONS.map(l => l.value));
			const category = oneOf(form, 'category', CATEGORIES.map(c => c.value));
			const stored = date(form, 'stored_on', { required: true });
			check(stored);
			const outputs = none ? [] : [{ location, best_before: date(form, 'best_before'),
				units: num(form, 'units', { min: 0.1, max: 999 }) }];
			if (!none) {
				const match = db().prepare('SELECT id FROM items WHERE archived=0 AND name=? COLLATE NOCASE AND location=? ORDER BY id DESC LIMIT 1')
					.get(name, location);
				const target = op.outputId == null ? null : resolve(op.outputId, 'item');
				if ((match?.id ?? null) !== target || (target && revision('item', target) !== expectedRev(refs, op.itemRev, 'item', target)))
					throw new Conflict('O destino das doses mudou. Confirma o inventário.', key);
			}
			check(completePreparation(id, { none, name, category, allowPartial: fields.partial === 1, stored_on: stored, outputs, notes: '' }, user));
			const output = getPreparation(id)?.item_id;
			if (output) {
				effects.output = output;
				effects['item:' + output] = revision('item', output);
				for (const m of linked) effects['meal:' + m.id] = revision('meal', m.id);
			}
			for (const g of previous) effects['item:' + g.item_id] = revision('item', g.item_id);
			return id;
		}
		const prepId = createdId ?? id;
		// Preservar os registos existentes, incluindo o indicador de descongelação.
		const remaining = [...previous];
		const retained = new Set(ingredients.map(g => g.line).filter(Number.isSafeInteger));
		const extra = new Map();
		for (const g of ingredients) {
			// As filas anteriores à 1.19.1 não incluem o ID da linha.
			const at = g.line === null ? -1 : remaining.findIndex(old => old.item_id === g.itemId &&
				(g.line == null ? !retained.has(old.id) : old.id === g.line));
			if (g.line != null) check(at >= 0, 'O ingrediente já não pertence à preparação.');
			const old = at < 0 ? null : remaining.splice(at, 1)[0];
			extra.set(g.itemId, (extra.get(g.itemId) ?? 0) + g.units - (old?.units ?? 0));
			if (old) {
				if (old.units !== g.units)
					db().prepare('UPDATE prep_ingredients SET units=? WHERE id=?').run(g.units, old.id);
			} else check(addIngredient(prepId, g.itemId, g.units));
		}
		for (const old of remaining) {
			extra.set(old.item_id, (extra.get(old.item_id) ?? 0) - old.units);
			removeIngredient(old.id, prepId);
		}
		for (const [itemId, delta] of extra)
			if (delta > 1e-8 && getItem(itemId).free < 0) throw new Conflict('Faltam doses livres para os ingredientes.', key);
		return prepId;
	}
	const meal = create ? null : getEntry(id);
	if (action === 'status') {
		if (!meal || expected !== rev) throw new Conflict('O estado ou a refeição mudou. Confirma o consumo no servidor.', key);
		const status = oneOf(form, 'status', ['planned', 'eaten', 'skipped']);
		if (meal.item_id && (status === 'eaten' || meal.status === 'eaten') &&
			revision('item', meal.item_id) !== expectedRev(refs, op.itemRev, 'item', meal.item_id))
			throw new Conflict('O stock mudou. Confirma o consumo com as doses atuais.', key);
		check(setStatus(id, status, user));
		if (meal.item_id) effects['item:' + meal.item_id] = revision('item', meal.item_id);
		return id;
	}
	if (!create && (!meal || meal.status !== 'planned'))
		throw new Conflict('A refeição já não está planeada.', key);
	if (meal && expected !== rev)
		throw new Conflict('A refeição mudou noutro dispositivo.', key, {
			rev, title: meal.title, date: meal.date, slot: meal.slot, units: meal.units, person_id: meal.person_id
		});
	if (remove) { removeEntry(id); return id; }
	const day = date(form, 'date', { required: true, label: 'Dia' });
	check(day);
	const slot = oneOf(form, 'slot', SLOT_VALUES);
	const units = num(form, 'units', { min: 0.1, max: 99, label: 'Doses' });
	if (create && fields.prep_id != null) {
		const prepId = resolve(fields.prep_id, 'prep');
		if (getPreparation(prepId)?.status !== 'planned' || revision('prep', prepId) !== expectedRev(refs, op.prepRev, 'prep', prepId))
			throw new Conflict('A preparação mudou ou já foi concluída.', key);
		return addEntry({ date: day, slot, units, person_id: person, prep_id: prepId, item_id: null, title: null, notes: '' }, user);
	}
	const itemId = meal ? meal.item_id : fields.item_id == null ? null : resolve(fields.item_id, 'item');
	if (itemId) {
		const item = getItem(itemId);
		if (!item || item.archived || (create && revision('item', itemId) !== expectedRev(refs, op.itemRev, 'item', itemId)))
			throw new Conflict('O item associado mudou ou foi arquivado.', key);
		const extra = units - (meal?.units ?? 0);
		if (extra > 0 && extra > item.free + 1e-8)
			throw new Conflict('Já não há doses livres suficientes.', key);
	}
	const title = itemId || meal?.prep_id ? null : text(form, 'title', { required: true, max: 100, label: 'Refeição' });
	const values = { units, title, notes: meal?.notes ?? '', person_id: person };
	if (create) return addEntry({ ...values, item_id: itemId, date: day, slot }, user);
	moveEntry(id, day, slot, user);
	updateEntry(id, values, user);
	return id;
}

/** @param {number} user @param {any} body */
export function commitOffline(user, body) {
	check(Array.isArray(body.ops) && body.ops.length > 0 && body.ops.length <= 500);
	return transaction(() => {
		const refs = new Map();
		for (const op of body.ops) {
			check(typeof op?.key === 'string' && /^[a-f0-9-]{36}$/.test(op.key) && !refs.has(op.key));
			const digest = createHash('sha256').update(JSON.stringify(op)).digest('hex');
			const receipt = db().prepare('SELECT * FROM offline_receipts WHERE user_id = ? AND op = ?').get(user, op.key);
			let id, rev;
			/** @type {Record<string,any>} */
			let effects = {};
			if (receipt) {
				check(receipt.digest === digest, 'Identificador já utilizado.');
				id = receipt.result_id;
				rev = receipt.revision;
				effects = JSON.parse(String(receipt.effects));
			} else {
				try { id = apply(op, user, refs, effects); }
				catch (error) {
					if (error instanceof ValidationError) throw new Conflict(error.message, op.key);
					throw error;
				}
				rev = revision(op.kind, id);
				db().prepare('INSERT INTO offline_receipts (user_id,op,digest,result_id,revision,effects) VALUES (?, ?, ?, ?, ?, ?)')
					.run(user, op.key, digest, id, rev, JSON.stringify(effects));
			}
			refs.set(op.key, { id, rev, kind: op.kind, effects });
			if (effects.output) refs.set(op.key + ':output', { id: effects.output, kind: 'item',
				rev: effects['item:' + effects.output], effects });
		}
	});
}
