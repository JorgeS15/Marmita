import { change, park, sync } from '../../static/offline-store.js';

const OWNER = 'marmita-offline-owner';

/** @param {number} id */
export function enabled(id) {
	try { return localStorage.getItem(OWNER) === String(id); } catch { return false; }
}

export async function forget() {
	try {
		const state = await change();
		if (state?.ops.length && !confirm('Há alterações por enviar. Queres apagá-las definitivamente?')) return false;
		await change((now) => {
			if (now?.stamp !== state?.stamp) throw new Error('A cópia foi alterada.');
			return null;
		});
		localStorage.removeItem('marmita-offline-v1');
		localStorage.removeItem(OWNER);
		return true;
	} catch { return false; }
}

/** @param {number | undefined} id @param {boolean} [activate] */
export async function syncOffline(id, activate = false) {
	try {
		if (!id || !enabled(id)) {
			localStorage.removeItem('marmita-offline-v1');
			await change((state, store) => state && state.owner !== id ? park(state, store) : undefined);
			if (!id || !activate) return false;
			localStorage.setItem(OWNER, String(id));
		}
		const status = await sync(id);
		if (status === 'ok') localStorage.removeItem('marmita-offline-v1');
		return status === 'ok';
	} catch { return false; }
}
