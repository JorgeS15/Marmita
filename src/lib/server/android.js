// App Android (Trusted Web Activity): ficheiro Digital Asset Links.
// O Chrome só abre a app em ecrã inteiro (sem a barra de endereço) se o servidor
// declarar, em /.well-known/assetlinks.json, que confia na app com esta assinatura.

export const ANDROID_PACKAGE = 'io.github.jorges15.marmita';

/**
 * Normaliza uma impressão digital SHA-256 do certificado de assinatura
 * (aceita com ou sem ":" e em minúsculas). Devolve null se não for válida.
 * @param {string} raw
 */
export function normalizeFingerprint(raw) {
	const hex = raw.replace(/[\s:]/g, '').toUpperCase();
	if (!/^[0-9A-F]{64}$/.test(hex)) return null;
	return hex.match(/../g)?.join(':') ?? null;
}

/**
 * Conteúdo de assetlinks.json a partir das variáveis de ambiente.
 * ANDROID_CERT_SHA256: uma ou mais impressões digitais, separadas por vírgulas.
 * ANDROID_PACKAGE: opcional, para quem compila a app com outro applicationId.
 * @param {Record<string, string | undefined>} env
 */
export function assetLinks(env) {
	const fingerprints = (env.ANDROID_CERT_SHA256 ?? '')
		.split(',')
		.map((f) => normalizeFingerprint(f))
		.filter((f) => f !== null);
	if (fingerprints.length === 0) return [];
	return [
		{
			relation: ['delegate_permission/common.handle_all_urls'],
			target: {
				namespace: 'android_app',
				package_name: env.ANDROID_PACKAGE?.trim() || ANDROID_PACKAGE,
				sha256_cert_fingerprints: [...new Set(fingerprints)]
			}
		}
	];
}
