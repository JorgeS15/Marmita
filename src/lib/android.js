// Deteção da app Android (Trusted Web Activity). Ao abrir a app, o Chrome passa
// como referrer "android-app://<pacote>"; fica registado no dispositivo, porque
// o referrer desaparece ao navegar.

const KEY = 'marmita-android-app';
const REFERRER = 'android-app://io.github.jorges15.marmita';

/** Regista que a página foi aberta pela app Android (chamar no arranque). */
export function detectAndroidApp() {
	try {
		if (document.referrer.startsWith(REFERRER)) localStorage.setItem(KEY, '1');
	} catch {
		/* sem localStorage */
	}
}

/** A página está (ou já esteve, neste dispositivo) dentro da app Android? */
export function isAndroidApp() {
	try {
		return document.referrer.startsWith(REFERRER) || localStorage.getItem(KEY) === '1';
	} catch {
		return false;
	}
}
