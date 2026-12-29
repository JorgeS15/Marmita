import { createHash } from 'node:crypto';
import { db, transaction } from './db.js';
import { getItem, createItem, updateItem, setArchived } from './items.js';
import { getEntry, addEntry, moveEntry, updateEntry, removeEntry } from './plan.js';
import { parseItem } from './item-form.js';
import { ValidationError, date, oneOf, num, text } from './validate.js';
import { SLOT_VALUES } from '$lib/constants.js';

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

/** @param {any} op @param {number} user @param {Map<string,any>} refs */
function apply(op, user, refs) {
	const { key, kind, action, fields } = op;
	check(kind === 'item' || kind === 'meal');
	check(['create', 'edit', 'remove'].includes(action));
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
	const expected = refs.get(op.rev)?.rev ?? op.rev;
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
		const input = parseItem(form);
		if (create) return createItem(input, user);
		if (item && input.quantity < item.quantity && input.quantity < item.planned)
			throw new Conflict('Já há mais doses reservadas do que o novo stock.', key);
		updateItem(id, { ...input, notes: item?.notes ?? '' }, user);
		return id;
	}
	const meal = create ? null : getEntry(id);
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
	const person = fields.person_id == null ? null : resolve(fields.person_id, 'person');
	if (person && !db().prepare('SELECT 1 FROM users WHERE id=?').get(person))
		throw new Conflict('Essa pessoa já não existe.', key);
	const itemId = meal ? meal.item_id : fields.item_id == null ? null : resolve(fields.item_id, 'item');
	if (itemId) {
		const item = getItem(itemId);
		if (!item || item.archived || (create && revision('item', itemId) !== (refs.get(op.itemRev)?.rev ?? op.itemRev)))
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
			if (receipt) {
				check(receipt.digest === digest, 'Identificador já utilizado.');
				refs.set(op.key, { id: receipt.result_id, rev: receipt.revision, kind: op.kind });
				continue;
			}
			let id;
			try { id = apply(op, user, refs); }
			catch (error) {
				if (error instanceof ValidationError) throw new Conflict(error.message, op.key);
				throw error;
			}
			const rev = revision(op.kind, id);
			db().prepare('INSERT INTO offline_receipts VALUES (?, ?, ?, ?, ?)').run(user, op.key, digest, id, rev);
			refs.set(op.key, { id, rev, kind: op.kind });
		}
	});
}
