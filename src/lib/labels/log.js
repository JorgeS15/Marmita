// Envia eventos da etiquetadora para o log do servidor (docker logs), para se
// perceber o que aconteceu num telemóvel sem consola. Nunca falha nem bloqueia.

/**
 * @param {string} event ex.: "bt-ligar", "bt-erro", "bt-impresso"
 * @param {string} [detail]
 */
export function logLabel(event, detail = '') {
	try {
		console.info(`[etiquetas] ${event}`, detail);
		fetch('/etiquetas/log', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ event, detail: String(detail).slice(0, 500) }),
			keepalive: true
		}).catch(() => {});
	} catch {
		// sem fetch (testes) ou sem rede: ignora
	}
}
