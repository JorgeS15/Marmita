import { describe, expect, test } from 'vitest';
import { bluetoothMessage } from '$lib/labels/bluetooth.svelte.js';

const err = (/** @type {string} */ name, /** @type {string} */ message) => Object.assign(new Error(message), { name });

describe('mensagens de erro do Bluetooth', () => {
	test('fechar a lista sem escolher não mostra erro', () => {
		expect(bluetoothMessage(err('NotFoundError', 'User cancelled the requestDevice() chooser.'))).toBe('');
	});

	test('Bluetooth desligado ou API desativada não fica em silêncio', () => {
		const off = err('NotFoundError', 'Bluetooth adapter not available.');
		expect(bluetoothMessage(off)).toContain('Bluetooth não está disponível');
		expect(bluetoothMessage(off)).toContain('adapter not available');
		const disabled = err('NotFoundError', 'Web Bluetooth API globally disabled.');
		expect(bluetoothMessage(disabled, true)).toContain('brave://flags');
	});

	test('serviço em falta, ligação e permissões', () => {
		expect(bluetoothMessage(err('NotFoundError', 'No Services matching UUID found in Device.'))).toContain('serviço de impressão');
		expect(bluetoothMessage(err('NetworkError', 'GATT Server is disconnected.'))).toContain('app da Marklife está fechada');
		expect(bluetoothMessage(err('SecurityError', 'x'))).toContain('HTTPS');
		expect(bluetoothMessage(err('NotAllowedError', 'x'))).toContain('autorização');
	});
});
