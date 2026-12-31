import { beforeAll, describe, expect, test } from 'vitest';
import { db } from '$lib/server/db.js';
import { addEntry } from '$lib/server/plan.js';
import { today } from '$lib/dates.js';
import { adjustQuantity, moveDoses } from '$lib/server/items.js';
import { item, stock, user } from './helpers.js';

let u = 0;
beforeAll(() => {
	u = user('jorge');
});

/** @param {number} itemId @param {string} date */
const meal = (itemId, date) =>
	addEntry({ date, slot: 'jantar', item_id: itemId, title: null, units: 1, notes: '', person_id: null }, u);
const itemOf = (/** @type {number} */ e) => /** @type {any} */ (db().prepare('SELECT item_id FROM plan_entries WHERE id = ?').get(e)).item_id;

describe('mover doses entre locais', () => {
	test('congelar parte: cria o item no congelador e leva as refeições mais distantes', () => {
		const src = item({ name: 'Caril', location: 'frigorifico', quantity: 5, stored_on: '2026-11-01' });
		const a = meal(src, '2026-11-02');
		const b = meal(src, '2026-11-03');
		const c = meal(src, '2026-11-20');
		const d = meal(src, '2026-11-25');
		const to = /** @type {number} */ (moveDoses(src, { units: 2, location: 'congelador', best_before: null }, u));
		expect(to).not.toBe(src);
		expect(db().prepare('SELECT name, location, stored_on FROM items WHERE id = ?').get(to)).toEqual({
			name: 'Caril',
			location: 'congelador',
			stored_on: today()
		});
		expect(stock(src)).toEqual({ quantity: 3, planned: 2, free: 1 });
		expect(stock(to)).toEqual({ quantity: 2, planned: 2, free: 0 });
		expect([a, b, c, d].map(itemOf)).toEqual([src, src, to, to]);
	});

	test('descongelar: junta-se ao item do frigorífico e leva a refeição mais próxima', () => {
		const fridge = item({ name: 'Lasanha', location: 'frigorifico', quantity: 0 });
		const freezer = item({ name: 'Lasanha', location: 'congelador', quantity: 3 });
		const soon = meal(freezer, '2026-11-02');
		const later = meal(freezer, '2026-11-09');
		expect(moveDoses(freezer, { units: 1, location: 'frigorifico', best_before: '2026-11-04' }, u)).toBe(fridge);
		expect(stock(fridge).quantity).toBe(1);
		expect(stock(freezer).quantity).toBe(2);
		expect(db().prepare('SELECT best_before FROM items WHERE id = ?').get(fridge)).toEqual({ best_before: '2026-11-04' });
		expect([soon, later].map(itemOf)).toEqual([fridge, freezer]);
	});

	test('meias doses e validações', () => {
		const src = item({ name: 'Sopa', location: 'frigorifico', quantity: 1.5 });
		moveDoses(src, { units: 0.5, location: 'congelador', best_before: null }, u);
		expect(stock(src).quantity).toBe(1);
		expect(() => moveDoses(src, { units: 2, location: 'congelador', best_before: null }, u)).toThrow(/Só há 1 dose\./);
		expect(() => moveDoses(src, { units: 1, location: 'frigorifico', best_before: null }, u)).toThrow(/outro local/);
		expect(moveDoses(999999, { units: 1, location: 'congelador', best_before: null }, u)).toBeNull();
	});
});

test('limite de 999 também no ajuste e na transferência', () => {
	const full = item({ name: 'Cheio', quantity: 999 });
	const source = item({ name: 'Cheio', location: 'despensa' });
	expect(() => adjustQuantity(full, 1, u)).toThrow(/999/);
	expect(() => moveDoses(source, { units: 1, location: 'congelador', best_before: null }, u)).toThrow(/999/);
	expect(stock(source).quantity).toBe(1);
	expect(stock(full).quantity).toBe(999);
});

test('a transferência procura uma reserva que caiba e respeita a ordem do dia', () => {
	const src = item({ name: 'Massas', location: 'frigorifico', quantity: 4 });
	const dinner = meal(src, '2026-10-12');
	const lunch = addEntry({ item_id: src, title: null, slot: 'almoco', date: '2026-10-12', units: 1, notes: '', person_id: null }, u);
	const big = addEntry({ item_id: src, title: null, slot: 'jantar', date: '2026-10-13', units: 2, notes: '', person_id: null }, u);
	const target = moveDoses(src, { units: 1, location: 'congelador', best_before: null }, u);
	expect([dinner, lunch, big].map(itemOf)).toEqual([target, src, src]);
	expect(stock(src).free).toBe(0);
});

test('mover parte de uma reserva indivisível não cria um défice', () => {
	const src = item({ name: 'Porção', location: 'frigorifico', quantity: 1 });
	meal(src, '2026-10-12');
	expect(() => moveDoses(src, { units: 0.5, location: 'congelador', best_before: null }, u)).toThrow(/reserva/);
	expect(stock(src).quantity).toBe(1);
	expect(db().prepare("SELECT count(*) n FROM items WHERE name='Porção'").get()?.n).toBe(1);
});
