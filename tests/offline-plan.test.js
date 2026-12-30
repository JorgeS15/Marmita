import { expect, test } from 'vitest';
import { project } from '../static/offline-plan.js';

const meal = { id: 2, item_id: 1, units: 1.5, status: 'planned' };
const item = { id: 1, name: 'Sopa', quantity: 0.5, planned: 1.5 };
/** @param {string} status */
const mark = (status) => ({ kind: 'meal', action: 'status', id: 2, key: status, fields: { status } });

test('consumo parcial e reposição exata sem alterar a base', () => {
	const days = [{ meals: [meal], preparations: [] }];
	const base = { days, items: [item] };
	const eaten = project({ ...base, ops: [mark('eaten')] });
	expect(eaten.item(1)).toMatchObject({ quantity: 0, planned: 0 });
	expect(eaten.meals[0].deducted).toBe(0.5);
	const undone = project({ ...base, ops: [mark('eaten'), mark('planned')] });
	expect(undone.item(1)).toMatchObject({ quantity: 0.5, planned: 1.5 });
	expect(project({ ...base, ops: [mark('skipped')] }).item(1)).toMatchObject({ quantity: 0.5, planned: 0 });
	expect(meal.status).toBe('planned');
	expect(item.quantity).toBe(0.5);
});

test('refeição consumida antes de concluir desconta da produção e liberta ingredientes', () => {
	const prep = { id: 3, status: 'planned', ingredients: [{ item_id: 1, units: 0.5 }] };
	const days = [{ meals: [{ ...meal, item_id: null, prep_id: 3 }], preparations: [prep] }];
	const complete = { kind: 'prep', action: 'complete', id: 3, key: 'done',
		fields: { target: 'stock', name: 'Arroz', units: 4, location: 'frigorifico' } };
	const state = project({ days, items: [{ ...item, planned: 0.5 }], ops: [mark('eaten'), complete] });
	expect(state.item(1)).toMatchObject({ quantity: 0, planned: 0 });
	expect(state.item('done:output')).toMatchObject({ quantity: 2.5, planned: 0 });
	expect(state.meals[0].deducted).toBe(1.5);
	expect(prep.status).toBe('planned');
});

test('desconto parcial por data, período e ID, incluindo outras semanas', () => {
	const linked = { prep_id: 3, units: 1, status: 'eaten', slot: 'almoco', date: '2026-12-30' };
	const prep = { id: 3, status: 'planned', ingredients: [],
		otherMeals: [{ ...linked, id: 8, date: '2026-12-22' }] };
	const days = [{ meals: [{ ...linked, id: 1, slot: 'jantar' }, { ...linked, id: 4 }, { ...linked, id: 2 }],
		preparations: [prep] }];
	const complete = { kind: 'prep', action: 'complete', id: 3, key: 'done',
		fields: { target: 'stock', name: 'Arroz', units: 2.5, location: 'frigorifico' } };
	const state = project({ days, items: [], ops: [complete] });
	expect(state.meals.map(m => m.deducted)).toEqual([0, 0.5, 1]);
	expect(state.preps[0].otherMeals[0].deducted).toBe(1);
});
