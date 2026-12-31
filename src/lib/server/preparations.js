import { db, transaction } from './db.js';
import { returnStock, takeStock } from './plan.js';
import { ValidationError } from './validate.js';
import { mergedDates } from './items.js';
import { addDays } from '$lib/dates.js';

/**
 * @typedef {object} Preparation
 * @property {number} id
 * @property {string} date
 * @property {string} title
 * @property {string} notes
 * @property {number | null} person_id
 * @property {string | null} person_name
 * @property {string | null} person_color
 * @property {'planned' | 'done'} status
 * @property {number | null} item_id
 * @property {string | null} item_name
 * @property {number} units_added
 * @property {number} created_item
 * @property {string | null} created_by_name
 */

const SELECT = `
	SELECT p.id, p.date, p.title, p.notes, p.person_id, p.status, p.item_id, p.units_added, p.created_item,
	       pu.display_name AS person_name, pu.color AS person_color,
	       i.name AS item_name, cu.display_name AS created_by_name
	FROM preparations p
	LEFT JOIN users pu ON pu.id = p.person_id
	LEFT JOIN users cu ON cu.id = p.created_by
	LEFT JOIN items i ON i.id = p.item_id`;

/** @param {string} start @returns {Preparation[]} */
export function listWeekPreparations(start) {
	return /** @type {any} */ (
		db()
			.prepare(`${SELECT} WHERE p.date BETWEEN ? AND ? ORDER BY p.date, p.id`)
			.all(start, addDays(start, 6))
	);
}

/** @param {number} id @returns {Preparation | undefined} */
export function getPreparation(id) {
	return /** @type {any} */ (db().prepare(`${SELECT} WHERE p.id = ?`).get(id));
}

/**
 * @param {{ date: string, title: string, notes: string, person_id: number | null }} d
 * @param {number} userId
 */
export function addPreparation(d, userId) {
	const res = db()
		.prepare(
			`INSERT INTO preparations (date, title, notes, person_id, created_by, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?)`
		)
		.run(d.date, d.title, d.notes, d.person_id, userId, userId);
	return Number(res.lastInsertRowid);
}

/**
 * @param {number} id
 * @param {{ date: string, title: string, notes: string, person_id: number | null }} d
 * @param {number} userId
 */
export function updatePreparation(id, d, userId) {
	return transaction(() => {
		const res = db()
			.prepare(
				`UPDATE preparations SET date = ?, title = ?, notes = ?, person_id = ?, updated_by = ?,
				   updated_at = datetime('now') WHERE id = ?`
			)
			.run(d.date, d.title, d.notes, d.person_id, userId, id);
		// As refeições ainda sem item acompanham o novo nome.
		db().prepare('UPDATE plan_entries SET title = ? WHERE prep_id = ? AND item_id IS NULL').run(d.title, id);
		return res.changes > 0;
	});
}

/** Preparações por fazer (para escolher ao planear uma refeição), da mais próxima para a mais distante. @param {string} from */
export function listOpenPreparations(from) {
	return /** @type {{ id: number, date: string, title: string }[]} */ (
		db()
			.prepare(
				`SELECT id, date, title FROM preparations
				 WHERE status = 'planned' AND date >= ? ORDER BY date, id`
			)
			.all(from)
	);
}

/** Copia a preparação para outros dias (fica por fazer). @param {number} id @param {string[]} dates @param {number} userId */
export function duplicatePreparation(id, dates, userId) {
	return transaction(() => {
		const p = getPreparation(id);
		if (!p) return 0;
		for (const date of dates) {
			addPreparation({ date, title: p.title, notes: p.notes, person_id: p.person_id }, userId);
		}
		return dates.length;
	});
}

/** Muda só o dia da preparação (arrastar no calendário). @param {number} id @param {string} date @param {number} userId */
export function movePreparation(id, date, userId) {
	return (
		db()
			.prepare(`UPDATE preparations SET date = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`)
			.run(date, userId, id).changes > 0
	);
}

/** @param {number} id */
export function removePreparation(id) {
	return db().prepare('DELETE FROM preparations WHERE id = ?').run(id).changes > 0;
}

/** Itens com o mesmo nome (para juntar as doses em vez de criar um item novo). @param {string} title */
export function itemsNamed(title) {
	return /** @type {{ id: number, name: string, quantity: number, location: string }[]} */ (
		db()
			.prepare(
				`SELECT id, name, quantity, location FROM items
				 WHERE archived = 0 AND name = ? COLLATE NOCASE ORDER BY id DESC`
			)
			.all(title.trim())
	);
}

/** Ordem em que as doses de uma preparação são comidas: primeiro o que não aguenta tanto tempo. */
const LOCATION_ORDER = ['frigorifico', 'despensa', 'congelador'];

/**
 * @typedef {{ location: string, units: number, best_before: string | null }} PrepOutputInput
 * @typedef {{ id: number, prep_id: number, item_id: number | null, units: number, created: number, moved: number, prior_dates: string | null,
 *   name: string | null, location: string | null, stored_on: string | null, best_before: string | null }} PrepOutput
 */

/** Itens que receberam doses das preparações (um por local). @param {number[]} prepIds @returns {PrepOutput[]} */
export function listOutputs(prepIds) {
	if (!prepIds.length) return [];
	return /** @type {any} */ (
		db()
			.prepare(
				`SELECT o.*, i.name, i.location, i.stored_on, i.best_before FROM prep_outputs o LEFT JOIN items i ON i.id = o.item_id
				 WHERE o.prep_id IN (${prepIds.map(() => '?').join(',')}) ORDER BY o.id`
			)
			.all(...prepIds)
	);
}

/**
 * Confirma a preparação: desconta os ingredientes e põe as doses no inventário,
 * divididas por local (um item por local, com o nome da preparação). Se já
 * houver um item com o mesmo nome nesse local, as doses juntam-se a ele.
 * Com `none`, não põe nada no inventário.
 * As refeições de "Para quando?" ficam com o item de cada local: as mais
 * próximas com o frigorífico (depois a despensa) e as mais distantes com o congelador.
 * @param {number} id
 * @param {{ none?: boolean, allowPartial?: boolean, outputs: PrepOutputInput[], name: string, category: string,
 *   stored_on: string, notes: string }} d
 * @param {number} userId
 */
export function completePreparation(id, d, userId) {
	return transaction(() => {
		const prep = getPreparation(id);
		if (!prep || prep.status === 'done') return false;
		if (!d.allowPartial && db().prepare(
			'SELECT 1 FROM prep_ingredients g JOIN items i ON i.id=g.item_id WHERE g.prep_id=? GROUP BY g.item_id HAVING SUM(g.units)>i.quantity+0.00000001'
		).get(id)) throw new ValidationError('Faltam ingredientes. Confirma o desconto parcial antes de concluir.');
		consumeIngredients(id);
		const outputs = d.none ? [] : d.outputs.filter((o) => o.units > 0);
		outputs.sort((a, b) => LOCATION_ORDER.indexOf(a.location) - LOCATION_ORDER.indexOf(b.location));

		/** @type {{ itemId: number, left: number }[]} */
		const placed = [];
		for (const o of outputs) {
			const existing = /** @type {{ id: number } | undefined} */ (
				db()
					.prepare(
						`SELECT id FROM items WHERE archived = 0 AND name = ? COLLATE NOCASE AND location = ?
						 ORDER BY id DESC LIMIT 1`
					)
					.get(d.name.trim(), o.location)
			);
			let itemId;
			let created = 0;
			let prior = null;
			if (existing) {
				itemId = existing.id;
				const dates = mergedDates(itemId, o.units, d.stored_on, o.best_before);
				prior = dates.prior;
				db()
					.prepare(
						`UPDATE items SET quantity = ROUND(quantity + ?, 2), stored_on = ?,
						   best_before = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ?`
					)
					.run(o.units, dates.stored, dates.until, userId, itemId);
			} else {
				const res = db()
					.prepare(
						`INSERT INTO items (name, category, location, quantity, stored_on, best_before, notes, created_by, updated_by)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
					)
					.run(d.name, d.category, o.location, o.units, d.stored_on, o.best_before, d.notes, userId, userId);
				itemId = Number(res.lastInsertRowid);
				created = 1;
			}
			db().prepare('INSERT INTO prep_outputs (prep_id, item_id, units, created, prior_dates) VALUES (?, ?, ?, ?, ?)').run(id, itemId, o.units, created, prior);
			placed.push({ itemId, left: o.units });
		}

		const main = placed[0] ?? null;
		db()
			.prepare(
				`UPDATE preparations SET status = 'done', item_id = ?, units_added = ?, created_item = 0, updated_by = ?,
				   updated_at = datetime('now') WHERE id = ?`
			)
			.run(main?.itemId ?? null, outputs.reduce((n, o) => n + o.units, 0), userId, id);

		if (placed.length) {
			// Refeições já planeadas com esta preparação passam a usar os itens (contam no stock),
			// por ordem de data; as que já foram comidas descontam agora.
			const meals = /** @type {{ id: number, units: number, status: string }[]} */ (
				db()
					.prepare(
						`SELECT id, units, status FROM plan_entries WHERE prep_id = ?
						 ORDER BY date, CASE slot WHEN 'pequeno_almoco' THEN 0 WHEN 'lanche_manha' THEN 1 WHEN 'almoco' THEN 2
						   WHEN 'lanche_tarde' THEN 3 ELSE 4 END, id`
					)
					.all(id)
			);
			for (const e of meals) {
				const target = placed.find((p) => p.left >= e.units - 1e-9) ?? placed.find((p) => p.left > 0) ?? placed[placed.length - 1];
				if (e.status !== 'skipped') target.left = Math.round((target.left - e.units) * 100) / 100;
				const deducted = e.status === 'eaten' ? takeStock(target.itemId, e.units) : 0;
				db().prepare('UPDATE plan_entries SET item_id = ?, deducted = ? WHERE id = ?').run(target.itemId, deducted, e.id);
			}
		}
		return true;
	});
}

/** Desfaz a confirmação: retira as doses que tinham sido somadas (sem descer abaixo de 0). @param {number} id @param {number} userId */
export function undoPreparation(id, userId) {
	return transaction(() => {
		const prep = getPreparation(id);
		if (!prep || prep.status !== 'done') return false;
		for (const o of listOutputs([id])) {
			if (o.item_id == null || o.moved)
				throw new ValidationError('O destino foi removido ou houve uma transferência. Não é possível desfazer sem afetar outras doses.');
			// Cada saída guarda as datas em vigor antes da junção ao lote.
			if (db().prepare('SELECT 1 FROM prep_outputs WHERE item_id=? AND id>?').get(o.item_id, o.id))
				throw new ValidationError('Outra preparação acrescentou doses a este item. Desfaz primeiro a preparação mais recente.');
			// Devolve o que as refeições comidas tinham descontado deste item e retira as doses que a preparação lhe somou.
			const back = /** @type {{ n: number }} */ (
				db()
					.prepare(`SELECT COALESCE(SUM(deducted), 0) AS n FROM plan_entries WHERE prep_id = ? AND item_id = ? AND status = 'eaten'`)
					.get(id, o.item_id)
			).n;
			returnStock(o.item_id, back);
			if (takeStock(o.item_id, o.units) < o.units - 1e-8)
				throw new ValidationError('Faltam doses no destino original. A preparação mantém-se concluída.');
			if (o.prior_dates) {
				const [before, expiry, applied, until] = JSON.parse(o.prior_dates);
				db().prepare('UPDATE items SET stored_on=?, best_before=? WHERE id=? AND stored_on IS ? AND best_before IS ?')
					.run(before, expiry, o.item_id, applied, until);
			}
		}
		restoreIngredients(id);
		db().prepare('UPDATE plan_entries SET item_id = NULL, deducted = 0 WHERE prep_id = ?').run(id);
		// Os itens criados por esta preparação desaparecem, se nada mais os usar.
		for (const o of listOutputs([id])) {
			if (!o.created || o.item_id == null) continue;
			db()
				.prepare(
					`DELETE FROM items WHERE id = ? AND quantity = 0
					   AND NOT EXISTS (SELECT 1 FROM plan_entries WHERE item_id = items.id)
					   AND NOT EXISTS (SELECT 1 FROM prep_ingredients WHERE item_id = items.id)
					   AND NOT EXISTS (SELECT 1 FROM prep_outputs WHERE item_id = items.id AND prep_id != ?)`
				)
				.run(o.item_id, id);
		}
		db().prepare('DELETE FROM prep_outputs WHERE prep_id = ?').run(id);
		db()
			.prepare(
				`UPDATE preparations SET status = 'planned', item_id = NULL, units_added = 0, created_item = 0, updated_by = ?,
				   updated_at = datetime('now') WHERE id = ?`
			)
			.run(userId, id);
		return true;
	});
}

// ——— Ingredientes (itens do inventário usados na preparação) ———

/**
 * @typedef {{ id: number, prep_id: number, item_id: number, units: number, consumed: number,
 *   thawed: number, name: string, location: string, free: number }} Ingredient
 */

/** @param {number[]} prepIds @returns {Ingredient[]} */
export function listIngredients(prepIds) {
	if (!prepIds.length) return [];
	return /** @type {any} */ (
		db()
			.prepare(
				`SELECT g.*, s.name, s.location, s.free FROM prep_ingredients g
				 JOIN item_stock s ON s.id = g.item_id
				 WHERE g.prep_id IN (${prepIds.map(() => '?').join(',')}) ORDER BY g.id`
			)
			.all(...prepIds)
	);
}

/** @param {number} prepId @param {number} itemId @param {number} units */
export function addIngredient(prepId, itemId, units) {
	const prep = getPreparation(prepId);
	if (!prep || prep.status !== 'planned') return false;
	db().prepare('INSERT INTO prep_ingredients (prep_id, item_id, units) VALUES (?, ?, ?)').run(prepId, itemId, units);
	return true;
}

/** @param {number} id ingrediente @param {number} prepId */
export function removeIngredient(id, prepId) {
	return (
		db()
			.prepare(
				`DELETE FROM prep_ingredients WHERE id = ? AND prep_id = ?
				   AND prep_id IN (SELECT id FROM preparations WHERE status = 'planned')`
			)
			.run(id, prepId).changes > 0
	);
}

/** Desconta os ingredientes do stock (guarda quanto foi mesmo descontado). @param {number} prepId */
function consumeIngredients(prepId) {
	const rows = /** @type {{ id: number, item_id: number, units: number }[]} */ (
		db().prepare('SELECT id, item_id, units FROM prep_ingredients WHERE prep_id = ? ORDER BY id').all(prepId)
	);
	for (const g of rows) {
		db().prepare('UPDATE prep_ingredients SET consumed = ? WHERE id = ?').run(takeStock(g.item_id, g.units), g.id);
	}
}

/** Repõe no stock o que os ingredientes tinham descontado. @param {number} prepId */
function restoreIngredients(prepId) {
	const rows = /** @type {{ id: number, item_id: number, consumed: number }[]} */ (
		db().prepare('SELECT id, item_id, consumed FROM prep_ingredients WHERE prep_id = ?').all(prepId)
	);
	for (const g of rows) {
		if (g.consumed > 0) {
			db()
				.prepare(`UPDATE items SET quantity = ROUND(quantity + ?, 2), updated_at = datetime('now') WHERE id = ?`)
				.run(g.consumed, g.item_id);
		}
		db().prepare('UPDATE prep_ingredients SET consumed = 0 WHERE id = ?').run(g.id);
	}
}

/** Refeições planeadas com estas preparações. @param {number[]} prepIds */
export function listPrepMeals(prepIds) {
	if (!prepIds.length) return [];
	/** @typedef {{ id: number, prep_id: number, date: string, slot: string, units: number, status: string,
	 *   person_id: number | null, person_name: string | null, person_color: string | null }} PrepMeal */
	return /** @type {PrepMeal[]} */ (
		db()
			.prepare(
				`SELECT p.id, p.prep_id, p.date, p.slot, p.units, p.status, p.person_id,
				        u.display_name AS person_name, u.color AS person_color
				 FROM plan_entries p LEFT JOIN users u ON u.id = p.person_id
				 WHERE p.prep_id IN (${prepIds.map(() => '?').join(',')}) ORDER BY p.date, p.slot`
			)
			.all(...prepIds)
	);
}
