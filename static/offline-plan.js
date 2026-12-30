// Reconstruir a vista sem alterar a cópia base, mesmo depois de reabrir a app.
const round = value => Math.round(value * 100) / 100;

export function project(base) {
	const items = base.items.map(i => ({ ...i, location: i.place }));
	const meals = base.days.flatMap(d => d.meals.map(m => ({ ...m })));
	const preps = base.days.flatMap(d => d.preparations.map(p => ({
		date: d.date, ...p, otherMeals: (p.otherMeals ?? []).map(m => ({ ...m })), ingredients: p.ingredients ?? []
	})));
	const item = id => items.find(i => i.id === id);
	// A ordem de criação local corresponde à ordem dos futuros IDs no SQLite.
	const created = new Map(base.ops.map((op, index) => [op.key, index]));
	const slots = ['pequeno_almoco', 'lanche_manha', 'almoco', 'lanche_tarde', 'jantar'];
	const compare = (a, b) => String(a.date).localeCompare(String(b.date)) ||
		slots.indexOf(a.slot) - slots.indexOf(b.slot) ||
		(typeof a.id === 'number' ? (typeof b.id === 'number' ? a.id - b.id : -1)
			: typeof b.id === 'number' ? 1 : created.get(a.id) - created.get(b.id));
	const linked = prep => meals.filter(m => m.prep_id === prep.id).concat(prep.otherMeals);
	const reserve = (entry, sign) => {
		const i = item(entry.item_id);
		if (i) i.planned = round(i.planned + sign * entry.units);
	};
	function adjust(i, delta, key) {
		if (!i) return 0;
		const before = i.quantity;
		i.quantity = round(Math.max(0, before + delta));
		i.rev = key;
		i.pending = true;
		return round(before - i.quantity);
	}
	function status(meal, next, key) {
		const i = item(meal.item_id);
		if (meal.status === 'planned') reserve(meal, -1);
		if (meal.status === 'eaten') adjust(i, meal.deducted ?? 0, key);
		meal.deducted = next === 'eaten' ? adjust(i, -meal.units, key) : 0;
		if (next === 'planned') reserve(meal, 1);
		Object.assign(meal, { status: next, rev: key, pending: true });
	}
	function complete(prep, op) {
		const f = op.fields;
		for (const g of prep.ingredients) adjust(item(g.item_id), -g.units, op.key);
		Object.assign(prep, { status: 'done', pending: true, rev: op.key });
		if (f.target === 'none') return;
		let output = item(op.outputId);
		if (!output) {
			output = { id: op.key + ':output', name: f.name, category: f.category,
				location: f.location, quantity: 0, planned: 0 };
			items.push(output);
		}
		if (!output.quantity || !output.stored_on) output.stored_on = f.stored_on;
		if (!output.quantity || !output.best_before || (f.best_before && f.best_before < output.best_before))
			output.best_before = f.best_before || null;
		adjust(output, f.units, op.key);
		for (const m of linked(prep).sort(compare)) {
			m.item_id = output.id;
			m.rev = op.key;
			if (m.status === 'planned') reserve(m, 1);
			if (m.status === 'eaten') m.deducted = adjust(output, -m.units, op.key);
		}
	}
	for (const op of base.ops) {
		const rows = op.kind === 'item' ? items : op.kind === 'prep' ? preps : meals;
		const old = rows.find(row => row.id === op.id);
		if (op.action === 'status') {
			if (old) status(old, op.fields.status, op.key);
			continue;
		}
		if (old && op.kind === 'meal') reserve(old, -1);
		if (old && op.kind === 'prep' && old.status === 'planned') {
			for (const g of old.ingredients) reserve(g, -1);
			if (op.action === 'complete') { complete(old, op); continue; }
		}
		if (op.action === 'remove') {
			if (old) rows.splice(rows.indexOf(old), 1);
			continue;
		}
		const row = old ?? { id: op.key, planned: 0, status: 'planned', otherMeals: [] };
		if (op.kind === 'prep') {
			if (old && old.title !== op.fields.title) {
				for (const m of linked(row)) {
					m.title = op.fields.title;
					m.rev = op.key;
				}
			}
			if (row.status === 'planned') {
				row.ingredients = op.ingredients;
				for (const g of row.ingredients) reserve(g, 1);
			}
		}
		const fields = { ...op.fields };
		if (op.kind === 'item' && op.quantityChanged === false) delete fields.quantity;
		Object.assign(row, fields, { rev: op.key, pending: true });
		if (!old) rows.push(row);
		if (op.kind === 'meal') reserve(row, 1);
	}
	for (const meal of meals) {
		if (item(meal.item_id)) meal.title = item(meal.item_id).name;
	}
	return { items, meals, preps, item, linked };
}
