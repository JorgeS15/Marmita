import { json } from '@sveltejs/kit';
import { listItems } from '$lib/server/items.js';
import { listWeek } from '$lib/server/plan.js';
import { listWeekPreparations, listIngredients, listPrepMeals } from '$lib/server/preparations.js';
import { getSettings } from '$lib/server/settings.js';
import { today, weekStartOf, weekDays, weekdayTitle, dayMonth } from '$lib/dates.js';
import { LOCATIONS, CATEGORIES, slotsFor, slotLabel, doses, STATUSES } from '$lib/constants.js';
import { listUsers } from '$lib/server/auth.js';
import { account, commitOffline, Conflict } from '$lib/server/offline.js';
import { db } from '$lib/server/db.js';
import { ValidationError } from '$lib/server/validate.js';

const headers = { 'cache-control': 'private, no-store' };

/** @type {import('./$types').RequestHandler} */
export function GET({ locals }) {
	if (!locals.user) return new Response(null, { status: 401 });
	const settings = getSettings();
	const current = today();
	const start = weekStartOf(current, settings.weekStartsMonday);
	const inventory = listItems();
	const entries = listWeek(start);
	const preparations = listWeekPreparations(start);
	const ids = preparations.map(p => p.id);
	const ingredients = listIngredients(ids);
	const linked = listPrepMeals(ids);
	const visible = new Set(entries.map(m => m.id));
	const outside = linked.filter(m => !visible.has(m.id));
	const lookup = db().prepare('SELECT row_id, revision FROM offline_revisions WHERE kind = ? AND row_id IN (SELECT value FROM json_each(?))');
	/** @param {string} kind @param {{id:number}[]} rows */
	const revisions = (kind, rows) => new Map(lookup.all(kind, JSON.stringify(rows.map(r => r.id)))
		.map(r => [r.row_id, r.revision]));
	const itemRev = revisions('item', inventory);
	const mealRev = revisions('meal', [...entries, ...outside]);
	const prepRev = revisions('prep', preparations);
	const byPrep = Map.groupBy(ingredients, g => g.prep_id);
	const byPrepMeals = Map.groupBy(outside, m => m.prep_id);
	const days = weekDays(start).map((date) => ({
		date, label: weekdayTitle(date) + ' · ' + dayMonth(date),
		meals: entries.filter((m) => m.date === date).map((m) => ({
			id: m.id, rev: mealRev.get(m.id), date, slot: m.slot, status: m.status, units: m.units,
			person_id: m.person_id, item_id: m.item_id, prep_id: m.prep_id, deducted: m.deducted,
			label: slotLabel(m.slot, settings.morningSnack), title: m.title,
			detail: [m.person_name, doses(m.units), STATUSES.find((s) => s.value === m.status)?.label]
				.filter(Boolean).join(' · ')
		})),
		preparations: preparations.filter((p) => p.date === date).map((p) => ({
			id: p.id, rev: prepRev.get(p.id), date, status: p.status,
			person_id: p.person_id, memo: p.notes,
			ingredients: (byPrep.get(p.id) ?? []).map(g => ({
				id: g.id, item_id: g.item_id, units: g.units, name: g.name, thawed: g.thawed
			})),
			otherMeals: (byPrepMeals.get(p.id) ?? [])
				.map(m => ({ id: m.id, date: m.date, slot: m.slot, status: m.status, units: m.units, rev: mealRev.get(m.id) })),
			label: 'Preparação', title: p.title, detail: p.status === 'done' ? 'Concluída' : 'Planeada'
		}))
	}));
	const items = inventory.map((i) => ({
		id: i.id, rev: itemRev.get(i.id), category: i.category, place: i.location,
		quantity: i.quantity, planned: i.planned, stored_on: i.stored_on, best_before: i.best_before,
		name: i.name, location: LOCATIONS.find((l) => l.value === i.location)?.label ?? i.location,
		stock: doses(i.quantity), free: doses(i.free), until: i.best_before
	}));
	return json({
		owner: locals.user.id, scope: account(locals.user.id), days, items, today: current, consumptions: true,
		locations: LOCATIONS, categories: CATEGORIES, slots: slotsFor(settings.morningSnack, true),
		people: listUsers().map((u) => ({ id: u.id, name: u.display_name }))
	}, { headers });
}

/** @type {import('./$types').RequestHandler} */
export async function POST(event) {
	const user = event.locals.user;
	if (!user) return new Response(null, { status: 401 });
	const body = await event.request.json().catch(() => null);
	if (body?.scope !== account(user.id)) return new Response(null, { status: 403, headers });
	try {
		commitOffline(user.id, body);
		return GET(event);
	} catch (error) {
		if (error instanceof Conflict)
			return json({ key: error.key, message: error.message, current: error.current }, { status: 409, headers });
		if (error instanceof ValidationError) return json({ message: error.message }, { status: 400, headers });
		throw error;
	}
}
