import { json } from '@sveltejs/kit';
import { listItems } from '$lib/server/items.js';
import { listWeek } from '$lib/server/plan.js';
import { listWeekPreparations } from '$lib/server/preparations.js';
import { getSettings } from '$lib/server/settings.js';
import { today, weekStartOf, weekDays, weekdayTitle, dayMonth } from '$lib/dates.js';
import { LOCATIONS, slotLabel, doses, STATUSES } from '$lib/constants.js';

/** @type {import('./$types').RequestHandler} */
export function GET({ locals }) {
	if (!locals.user) return new Response(null, { status: 401 });
	const settings = getSettings();
	const start = weekStartOf(today(), settings.weekStartsMonday);
	const entries = listWeek(start);
	const preparations = listWeekPreparations(start);
	const days = weekDays(start).map((date) => ({
		date, label: weekdayTitle(date) + ' · ' + dayMonth(date),
		meals: entries.filter((m) => m.date === date).map((m) => ({
			label: slotLabel(m.slot, settings.morningSnack), title: m.title,
			detail: [m.person_name, doses(m.units), STATUSES.find((s) => s.value === m.status)?.label]
				.filter(Boolean).join(' · ')
		})),
		preparations: preparations.filter((p) => p.date === date).map((p) => ({
			label: 'Preparação', title: p.title, detail: p.status === 'done' ? 'Concluída' : 'Planeada'
		}))
	}));
	const items = listItems().map((i) => ({
		name: i.name, location: LOCATIONS.find((l) => l.value === i.location)?.label ?? i.location,
		stock: doses(i.quantity), free: doses(i.free), until: i.best_before
	}));
	return json({ owner: locals.user.id, days, items }, { headers: { 'cache-control': 'private, no-store' } });
}
