import { CATEGORIES, LOCATIONS } from '$lib/constants.js';
import { date, num, oneOf, text } from './validate.js';

/** Lê e valida os campos do formulário de item. @param {FormData} form @param {number} [current] */
export function parseItem(form, current = 0) {
	return {
		name: text(form, 'name', { required: true, max: 100, label: 'Nome' }),
		category: oneOf(form, 'category', CATEGORIES.map((c) => c.value), { fallback: 'outro', label: 'Categoria' }),
		location: oneOf(form, 'location', LOCATIONS.map((l) => l.value), { fallback: 'congelador', label: 'Local' }),
		quantity: num(form, 'quantity', { min: 0, max: Math.max(999, current), label: 'Quantidade' }),
		stored_on: date(form, 'stored_on', { label: 'Data de congelação' }),
		best_before: date(form, 'best_before', { label: 'Consumir até' }),
		notes: text(form, 'notes', { max: 1000, label: 'Notas' })
	};
}
