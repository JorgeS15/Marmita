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

	test('sem ANDROID_CERT_SHA256 devolve uma lista vazia', () => {
		expect(assetLinks({})).toEqual([]);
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
