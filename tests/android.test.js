import { describe, expect, test } from 'vitest';
import { ANDROID_PACKAGE, assetLinks, normalizeFingerprint } from '$lib/server/android.js';

const FP = 'AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89:AB:CD:EF:01:23:45:67:89';

describe('assetlinks.json (app Android)', () => {
	test('impressão digital: aceita com ou sem ":" e em minúsculas', () => {
		expect(normalizeFingerprint(FP)).toBe(FP);
		expect(normalizeFingerprint(FP.replaceAll(':', '').toLowerCase())).toBe(FP);
		expect(normalizeFingerprint(' ' + FP.toLowerCase() + ' ')).toBe(FP);
		expect(normalizeFingerprint('AB:CD')).toBeNull();
		expect(normalizeFingerprint('zz'.repeat(32))).toBeNull();
	});

	test('só o pacote oficial recebe o certificado por omissão', () => {
		const [link] = assetLinks({});
		expect(link.target.package_name).toBe('io.github.jorges15.marmita');
		expect(link.target.sha256_cert_fingerprints).toEqual([
			'5A:DF:44:D3:47:49:1C:7B:8C:19:5B:BE:44:9C:70:07:C1:67:40:6B:12:D2:FA:83:2A:88:88:DF:E3:D0:48:08'
		]);
		expect(assetLinks({ ANDROID_PACKAGE: 'pt.exemplo.marmita' })).toEqual([]);
	});

	test('um valor vazio ou inválido desativa a associação', () => {
		expect(assetLinks({ ANDROID_CERT_SHA256: '' })).toEqual([]);
		expect(assetLinks({ ANDROID_CERT_SHA256: ' , lixo' })).toEqual([]);
	});

	test('várias impressões digitais, sem repetidos; pacote por omissão ou configurado', () => {
		const other = '11'.repeat(32);
		const [link] = assetLinks({ ANDROID_CERT_SHA256: `${FP}, ${FP.toLowerCase()},${other}` });
		expect(link.relation).toEqual(['delegate_permission/common.handle_all_urls']);
		expect(link.target.package_name).toBe(ANDROID_PACKAGE);
		expect(link.target.sha256_cert_fingerprints).toEqual([FP, normalizeFingerprint(other)]);

		const [custom] = assetLinks({ ANDROID_CERT_SHA256: FP, ANDROID_PACKAGE: 'pt.exemplo.marmita' });
		expect(custom.target.package_name).toBe('pt.exemplo.marmita');
	});
});
