import { createHash, randomBytes } from 'node:crypto';
import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db.js';
import { today } from '$lib/dates.js';
import { listWeek } from '$lib/server/plan.js';
import { slotLabel } from '$lib/constants.js';
import { getSettings } from '$lib/server/settings.js';

const headers = { 'cache-control': 'private, no-store' };
/** @param {string} token */
const digest = (token) => createHash('sha256').update(token).digest('hex');

/** @type {import('./$types').RequestHandler} */
export async function POST({ locals, request }) {
	if (!locals.sessionId) return new Response(null, { status: 401, headers });
	const action = (await request.formData()).get('action');
	if (action === 'revoke') {
		db().prepare('DELETE FROM widget_keys WHERE session_id = ?').run(locals.sessionId);
		return new Response(null, { status: 204, headers });
	}
	if (action !== 'create') return new Response(null, { status: 400, headers });
	const token = randomBytes(24).toString('base64url');
	db().prepare('INSERT OR REPLACE INTO widget_keys(session_id, digest) VALUES (?, ?)')
		.run(locals.sessionId, digest(token));
	return json({ token }, { headers });
}

// A chave não cria nem prolonga uma sessão. Só dá acesso às refeições do dia.
/** @type {import('./$types').RequestHandler} */
export function GET({ request }) {
	const token = /^Bearer ([A-Za-z0-9_-]{32})$/.exec(request.headers.get('authorization') ?? '')?.[1];
	if (!token || !db().prepare(`SELECT 1 FROM widget_keys w JOIN sessions s ON s.id = w.session_id
		WHERE w.digest = ? AND s.expires_at > ?`).get(digest(token), new Date().toISOString()))
		return new Response(null, { status: 401, headers });
	const date = today();
	const { morningSnack } = getSettings();
	const meals = listWeek(date)
		.filter((m) => m.date === date && m.status !== 'skipped')
		.map((m) => ({ slot: slotLabel(m.slot, morningSnack), title: m.title, eaten: m.status === 'eaten' }));
	return json({ date, meals }, { headers });
}
