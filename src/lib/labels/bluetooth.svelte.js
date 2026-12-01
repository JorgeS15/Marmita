// Ligação à etiquetadora partilhada por todas as páginas (mantém-se ao passar
// de item para item, até recarregar a app).

import { P15Printer } from './p15.js';
import { logLabel } from './log.js';

/** @type {P15Printer | null} */
let printer = null;

export const etiquetadora = $state({
	/** Nome anunciado (ex.: "P15_ZA15B_BLE"); vazio se nunca ligou. */
	name: '',
	connected: false,
	connecting: false,
	printing: false,
	/** 0–1 durante a impressão. */
	progress: 0,
	/** Bateria (%), se a impressora respondeu. @type {number | null} */
	battery: null,
	error: ''
});

/**
 * Pergunta a bateria. Não corre durante uma impressão (os envios por
 * Bluetooth não podem sobrepor-se): chamar depois de um lote inteiro.
 */
export async function lerBateria() {
	if (etiquetadora.printing) return;
	const level = await printer?.getBattery();
	if (level != null) etiquetadora.battery = level;
}

/** O browser é o Brave? (tem o Web Bluetooth desligado por omissão) */
async function isBrave() {
	try {
		return !!(await /** @type {any} */ (navigator).brave?.isBrave?.());
	} catch {
		return false;
	}
}

const BRAVE_HINT =
	'No Brave, o Bluetooth para sites está desligado por omissão: abre brave://flags, procura "Web Bluetooth", ativa e reinicia o Brave. Em alternativa, usa o Chrome ou imprime pelo Home Assistant.';

/** O utilizador fechou a lista de dispositivos sem escolher. @param {any} e */
const cancelled = (e) => e?.name === 'NotFoundError' && /cancel/i.test(e?.message ?? '');

/**
 * Mensagem para o utilizador (vazia se só cancelou).
 * @param {unknown} err @param {boolean} [brave]
 */
export function bluetoothMessage(err, brave = false) {
	const e = /** @type {any} */ (err);
	const raw = e?.message ? ` (${e.message})` : '';
	if (cancelled(e)) return '';
	if (e?.name === 'NotFoundError') {
		// Chrome usa NotFoundError também para "Bluetooth desligado", "sem adaptador",
		// "API desativada" e "serviço não encontrado".
		if (/adapter|disabled|globally/i.test(e?.message ?? '')) {
			return brave
				? BRAVE_HINT
				: `O Bluetooth não está disponível: confirma que está ligado no telemóvel e que o browser tem autorização para dispositivos próximos.${raw}`;
		}
		if (/service/i.test(e?.message ?? '')) {
			return `A etiquetadora ligou, mas não tem o serviço de impressão esperado. É uma P15 (ou compatível)?${raw}`;
		}
		return `${brave ? BRAVE_HINT : 'Não foi possível encontrar a etiquetadora.'}${raw}`;
	}
	if (e?.name === 'SecurityError') return `O browser não deixou usar o Bluetooth (precisa de HTTPS e de um toque no botão).${raw}`;
	if (e?.name === 'NotAllowedError') return `O browser não deu autorização para usar o Bluetooth.${raw}`;
	if (e?.name === 'NetworkError') {
		return `Não foi possível ligar. Confirma que a etiquetadora está ligada, perto, e que a app da Marklife está fechada.${raw}`;
	}
	return e?.message || 'Erro desconhecido.';
}

/** Escolhe a etiquetadora no seletor do browser e liga-se a ela. */
export async function ligar() {
	etiquetadora.error = '';
	etiquetadora.connecting = true;
	const brave = await isBrave();
	logLabel('bt-ligar', `${brave ? 'Brave' : 'browser'} · ${navigator.userAgent}`);
	try {
		const bt = /** @type {any} */ (navigator).bluetooth;
		// Bluetooth desligado ou sem adaptador: o Chrome nem chega a mostrar a lista.
		const available = typeof bt?.getAvailability === 'function' ? await bt.getAvailability().catch(() => true) : true;
		if (!available) {
			etiquetadora.error = brave
				? BRAVE_HINT
				: 'O Bluetooth deste dispositivo está desligado (ou o browser não tem acesso a ele). Liga-o e tenta de novo.';
			logLabel('bt-indisponivel', 'getAvailability() = false');
			return;
		}
		printer?.disconnect();
		printer = await P15Printer.request();
		printer.onDisconnect = () => {
			etiquetadora.connected = false;
			logLabel('bt-desligado', printer?.name ?? '');
		};
		etiquetadora.name = printer.name;
		etiquetadora.connected = true;
		etiquetadora.battery = null;
		logLabel('bt-ligado', `${printer.name} · créditos ${printer.usesCredits ? 'sim' : 'não'} · serviço ${printer.serviceUuid}`);
		lerBateria();
	} catch (err) {
		const e = /** @type {any} */ (err);
		if (cancelled(e)) {
			logLabel('bt-cancelado');
		} else {
			etiquetadora.error = bluetoothMessage(err, brave);
			logLabel('bt-erro', `${e?.name ?? 'Error'}: ${e?.message ?? err}${e?.phase ? ` (fase: ${e.phase})` : ''}`);
		}
	} finally {
		etiquetadora.connecting = false;
	}
}

export function desligar() {
	printer?.disconnect();
	printer = null;
	etiquetadora.connected = false;
	etiquetadora.name = '';
	etiquetadora.battery = null;
}

/**
 * Imprime. Se a impressora se tiver desligado entretanto, volta a ligar ao mesmo dispositivo.
 * @param {import('./p15.js').Raster} raster
 * @param {{ density?: number, copies?: number }} opts
 * @returns {Promise<boolean>}
 */
export async function imprimir(raster, opts) {
	if (!printer) return false;
	etiquetadora.error = '';
	etiquetadora.printing = true;
	etiquetadora.progress = 0;
	const t0 = Date.now();
	const what = `${opts.copies ?? 1} cópia(s) ${raster.width}×${raster.height} densidade ${opts.density ?? 2}`;
	try {
		await printer.print(raster, { ...opts, onProgress: (done, total) => (etiquetadora.progress = done / total) });
		etiquetadora.connected = printer.connected;
		logLabel('bt-impresso', `${what} em ${Date.now() - t0} ms`);
		return true;
	} catch (err) {
		const e = /** @type {any} */ (err);
		logLabel('bt-falhou', `${what}: ${e?.name ?? 'Error'}: ${e?.message ?? err}`);
		etiquetadora.error = bluetoothMessage(err);
		etiquetadora.connected = printer?.connected ?? false;
		return false;
	} finally {
		etiquetadora.printing = false;
	}
}
