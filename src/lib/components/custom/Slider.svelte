<script lang="ts">
	let {
		label,
		value,
		min,
		max,
		step = 1,
		scale = 1,
		unit = '',
		onchange
	}: {
		label: string;
		value: number;
		min: number;
		max: number;
		step?: number;
		scale?: number;
		unit?: string;
		onchange: (value: number) => void;
	} = $props();

	const shown = $derived(Math.round(value * scale * 100) / 100);

	function commit(input: HTMLInputElement) {
		const next = input.valueAsNumber;
		if (Number.isFinite(next)) onchange(Math.min(max, Math.max(min, next)) / scale);
	}
</script>

<div class="grid grid-cols-[minmax(4.5rem,auto)_1fr_5.5rem] items-center gap-3">
	<span class="text-muted truncate text-sm">{label}</span>
	<input
		type="range"
		class="range range-xs range-primary min-w-0"
		aria-label={label}
		aria-valuetext={unit ? `${shown}${unit}` : undefined}
		{min}
		{max}
		{step}
		value={shown}
		oninput={(e) => commit(e.currentTarget)}
	/>
	<label class="input input-sm btn-surface gap-1 px-2">
		<input
			type="number"
			class="min-w-0 flex-1 text-right tabular-nums"
			aria-label={label}
			{min}
			{max}
			step="any"
			value={shown}
			oninput={(e) => commit(e.currentTarget)}
		/>
		{#if unit}<span class="text-muted text-xs">{unit}</span>{/if}
	</label>
</div>
