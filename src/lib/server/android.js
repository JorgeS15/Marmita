// App Android (Trusted Web Activity): ficheiro Digital Asset Links.
// O Chrome só abre a app em ecrã inteiro (sem a barra de endereço) se o servidor
// declarar, em /.well-known/assetlinks.json, que confia na app com esta assinatura.

export const ANDROID_PACKAGE = 'io.github.jorges15.marmita';
// Certificado de assinatura do APK oficial, verificado com apksigner.
const OFFICIAL_CERT_SHA256 =
	'5A:DF:44:D3:47:49:1C:7B:8C:19:5B:BE:44:9C:70:07:C1:67:40:6B:12:D2:FA:83:2A:88:88:DF:E3:D0:48:08';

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
	const packageName = env.ANDROID_PACKAGE?.trim() || ANDROID_PACKAGE;
	// Um valor vazio explícito desativa a associação. Outros pacotes exigem certificado próprio.
	const defaultCert = packageName === ANDROID_PACKAGE ? OFFICIAL_CERT_SHA256 : '';
	const fingerprints = (env.ANDROID_CERT_SHA256 ?? defaultCert)
		.split(',')
		.map((f) => normalizeFingerprint(f))
		.filter((f) => f !== null);
	if (fingerprints.length === 0) return [];
	return [
		{
			relation: ['delegate_permission/common.handle_all_urls'],
			target: {
				namespace: 'android_app',
				package_name: packageName,
				sha256_cert_fingerprints: [...new Set(fingerprints)]
			}
		}
	];
}
