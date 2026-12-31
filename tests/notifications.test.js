import { expect, test, vi } from 'vitest';
import { addEntry } from '$lib/server/plan.js';
import { db } from '$lib/server/db.js';
import { today } from '$lib/dates.js';
import { saveSubscription, getPrefs, setPrefs, tick } from '$lib/server/notifications.js';
import { sendPush } from '$lib/server/webpush.js';
import { item, user } from './helpers.js';

vi.mock('$lib/server/webpush.js', async importOriginal => ({
	...await importOriginal(), sendPush: vi.fn()
}));

test('só o dispositivo que falhou volta a receber, com espera e limite de tentativas', async () => {
	const u = user();
	item({ best_before: today() }, u);
	for (const name of ['ok', 'retry', 'gone']) {
		saveSubscription(u, { endpoint: 'https://example.org/' + name, keys: { auth: 'test', p256dh: 'test' } }, '');
	}
	setPrefs(u, { ...getPrefs(u), thaw: 0, pending: 0, preps: 0, expiry: 1, expiry_time: '00:00' });
	const mock = vi.mocked(sendPush);
	mock.mockImplementation(async sub => ({
		status: sub.endpoint.endsWith('ok') ? 201 : sub.endpoint.endsWith('gone') ? 410 : 503, body: ''
	}));
	await tick();
	await tick();
	expect(mock).toHaveBeenCalledTimes(3);
	for (let n = 0; n < 4; n++) {
		db().exec('UPDATE push_attempts SET retry_at=0');
		await tick();
	}
	expect(mock.mock.calls.filter(([s]) => s.endpoint.endsWith('retry'))).toHaveLength(3);
	expect(mock.mock.calls.filter(([s]) => s.endpoint.endsWith('ok'))).toHaveLength(1);
	expect(db().prepare('SELECT count(*) n FROM push_subscriptions').get()?.n).toBe(2);
});

test('avisos pessoais não ficam escondidos por 100 refeições de outra pessoa', async () => {
	const other = user(), u = user();
	const entry = { date: '2020-01-01', slot: 'jantar', units: 1, title: 'Outra', notes: '', item_id: null };
	for (let n = 0; n < 100; n++) addEntry({ ...entry, person_id: other }, other);
	addEntry({ ...entry, person_id: u, title: 'Minha' }, u);
	saveSubscription(u, { endpoint: 'https://example.org/personal', keys: { auth: 'test', p256dh: 'test' } }, '');
	setPrefs(u, { ...getPrefs(u), thaw: 0, pending: 1, preps: 0, expiry: 0, pending_time: '00:00' });
	const mock = vi.mocked(sendPush);
	mock.mockClear().mockResolvedValue({ status: 201, body: '' });
	await tick();
	const personal = mock.mock.calls.find(([sub]) => sub.endpoint.endsWith('/personal'));
	expect(personal?.[1].body).toContain('Minha');
	expect(personal?.[1].body).not.toContain('Outra');
});
