import { error } from '@sveltejs/kit';

/** Eventos aceites (o resto é recusado, para o log não servir para tudo). */
const EVENTS = new Set([
	'bt-ligar',
	'bt-cancelado',
	'bt-ligado',
	'bt-erro',
	'bt-indisponivel',
	'bt-impresso',
	'bt-falhou',
	'bt-desligado'
]);

/** Uma linha só, sem caracteres de controlo. @param {unknown} s @param {number} max */
const clean = (s, max) =>
	String(s ?? '')
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.trim()
		.slice(0, max);

/**
 * Regista no log do servidor um evento da etiquetadora vindo do browser.
 * Corpo: { event, detail }.
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, locals }) {
	const body = await request.json().catch(() => null);
	const event = clean(body?.event, 40);
	if (!EVENTS.has(event)) error(400, 'Evento inválido.');
	const who = locals.user?.username ?? '?';
	console.log(`[etiquetas] ${who}: ${event}${body?.detail ? ` — ${clean(body.detail, 500)}` : ''}`);
	return new Response(null, { status: 204 });
}
