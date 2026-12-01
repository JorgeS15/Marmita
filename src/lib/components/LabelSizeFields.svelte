<script>
	// Tamanho da etiqueta e margem nas pontas (preferências deste dispositivo).
	import { LABEL_MARGINS, LABEL_SIZES } from '$lib/labels/model.js';
	import { labelPrefs, saveLabelPrefs } from '$lib/labels/printing.svelte.js';
</script>

<div class="grid-2">
	<label class="field">
		<span>Tamanho da etiqueta</span>
		<select bind:value={labelPrefs.size} onchange={saveLabelPrefs}>
			{#each LABEL_SIZES as s (s.value)}
				<option value={s.value}>{s.label}</option>
			{/each}
		</select>
	</label>
	<label class="field">
		<span>Margem nas pontas</span>
		<select bind:value={labelPrefs.margin} onchange={saveLabelPrefs}>
			{#each LABEL_MARGINS as m (m.value)}
				<option value={m.value}>{m.label}</option>
			{/each}
		</select>
	</label>
</div>
