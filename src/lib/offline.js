const KEY = 'marmita-offline-v1';
const OWNER = 'marmita-offline-owner';
let generation = 0;

/** @param {number} id */
export function enabled(id) {
	try { return localStorage.getItem(OWNER) === String(id); } catch { return false; }
}

export function forget() {
	generation++;
	try {
		localStorage.removeItem(KEY);
		localStorage.removeItem(OWNER);
	} catch { /* armazenamento bloqueado */ }
}

/** @param {number | undefined} id @param {boolean} [activate] */
export async function syncOffline(id, activate = false) {
	if (!id) { forget(); return false; }
	const ticket = ++generation;
	try {
		if (!enabled(id)) {
			forget();
			if (!activate) return false;
			localStorage.setItem(OWNER, String(id));
			return syncOffline(id);
		}
		const res = await fetch('/api/offline', { cache: 'no-store', redirect: 'manual' });
		if (ticket !== generation || !enabled(id)) return false;
		if (res.status === 401 || res.type === 'opaqueredirect') { forget(); return false; }
		if (!res.ok) return false;
		const snapshot = await res.json();
		if (ticket !== generation || !enabled(id)) return false;
		if (snapshot.owner !== id) { forget(); return false; }
		localStorage.setItem(KEY, JSON.stringify({ ...snapshot, saved: Date.now() }));
		return true;
	} catch { return false; }
}
