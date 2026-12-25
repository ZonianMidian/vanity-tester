<script lang="ts">
	import { toPackedColor, colorAlpha, toHexColor } from '#lib/custom.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { Droplet } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	import ColorPanel from '#lib/components/ColorPanel.svelte';

	let {
		label,
		color,
		onchange
	}: {
		label: string;
		color: number;
		onchange: (color: number) => void;
	} = $props();

	let open = $state(false);
	let container = $state<HTMLElement>();
	let trigger = $state<HTMLButtonElement>();

	const hex = $derived(toHexColor(color).slice(0, 7));
	const alpha = $derived(Math.round(colorAlpha(color) * 1000) / 10);

	function close(event: KeyboardEvent) {
		if (!open || event.key !== 'Escape') return;
		event.preventDefault();
		open = false;
		trigger?.focus();
	}
</script>

<svelte:window
	onkeydown={close}
	onpointerdown={(e) => {
		if (open && !container?.contains(e.target as Node)) open = false;
	}}
/>

<div bind:this={container} class="relative flex items-center gap-2">
	<button
		bind:this={trigger}
		type="button"
		class="checkerboard rounded-field border-base-content/15 focus-visible:outline-accent relative size-8 shrink-0 cursor-pointer overflow-hidden border focus-visible:outline-2 focus-visible:outline-offset-2"
		aria-label={label}
		{@attach tooltip(() => ({ title: label }))}
		aria-haspopup="dialog"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<span class="absolute inset-0" style:background-color={toHexColor(color)}></span>
	</button>

	<label class="input input-sm btn-surface w-24 gap-1 px-2">
		<Droplet class="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
		<input
			type="number"
			class="min-w-0 flex-1 text-right tabular-nums"
			aria-label={`${label} · ${$_('custom.opacity')}`}
			min="0"
			max="100"
			step="any"
			value={alpha}
			oninput={(e) => {
				const next = e.currentTarget.valueAsNumber;
				if (Number.isFinite(next)) onchange(toPackedColor(hex, next / 100));
			}}
		/>
		<span class="text-muted text-xs">%</span>
	</label>

	{#if open}
		<div
			transition:popover
			role="dialog"
			tabindex="-1"
			aria-label={label}
			class="bg-base-200 border-base-content/10 shadow-popover rounded-box absolute top-full left-0 z-20 mt-1 w-64 max-w-[calc(100vw-3rem)] border p-3"
		>
			<ColorPanel
				color={hex}
				onchange={(next) => onchange(toPackedColor(next, alpha / 100))}
			/>
		</div>
	{/if}
</div>
