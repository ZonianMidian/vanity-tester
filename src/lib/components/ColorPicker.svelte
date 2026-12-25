<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { DEFAULT_COLOR, twitchColors } from '#lib/cosmetics.ts';
	import { ChevronDown, RotateCcw } from '@lucide/svelte';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { _ } from 'svelte-i18n';

	import ColorPanel from '#lib/components/ColorPanel.svelte';

	let {
		tester,
		inline = false
	}: {
		tester: Tester;
		inline?: boolean;
	} = $props();

	let open = $state(false);
	let containerEl = $state<HTMLElement>();
	let triggerEl = $state<HTMLElement>();

	const color = $derived(tester.color.toUpperCase());

	const defaultColor = $derived(tester.user?.user.color ?? DEFAULT_COLOR);
	const isDefault = $derived(color === defaultColor.toUpperCase());

	function handlePointerDown(event: PointerEvent) {
		if (open && containerEl && !containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			open = false;
			triggerEl?.focus();
		}
	}
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleWindowKeydown} />

{#snippet panel()}
	<div class="space-y-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-muted text-sm font-semibold">
				{$_('toolbar.color')}
			</span>
			<button
				type="button"
				class="btn btn-ghost btn-xs gap-1"
				disabled={isDefault}
				onclick={() => tester.setColor(null)}
			>
				<RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
				{$_('toolbar.reset')}
			</button>
		</div>

		<ColorPanel color={tester.color} onchange={(color) => tester.setColor(color)} />

		<div>
			<div class="text-muted mb-1.5 text-xs">{$_('toolbar.color_presets')}</div>
			<div class="grid grid-cols-5 gap-1.5">
				{#each twitchColors as swatch (swatch)}
					{const active = $derived(color === swatch)}
					<button
						type="button"
						class="rounded-field focus-visible:outline-accent h-7 w-full cursor-pointer border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 {active
							? 'border-base-content ring-primary ring-2'
							: 'border-base-content/20 hover:border-base-content/70'}"
						style="background-color: {swatch}"
						aria-label={swatch}
						aria-pressed={active}
						{@attach tooltip(() => ({ title: swatch }))}
						onclick={() => tester.setColor(swatch)}
					></button>
				{/each}
			</div>
		</div>
	</div>
{/snippet}

{#if inline}
	<div>{@render panel()}</div>
{:else}
	<div bind:this={containerEl} class="relative">
		<button
			bind:this={triggerEl}
			type="button"
			class="btn btn-surface press gap-2 font-normal"
			aria-label={`${$_('toolbar.color')}: ${color}`}
			aria-haspopup="dialog"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<span
				class="border-base-content/25 h-4 w-4 shrink-0 rounded-xs border"
				style="background-color: {tester.color}"
				aria-hidden="true"
			></span>
			<span class="font-mono text-sm">{color}</span>
			<ChevronDown
				class="h-3.5 w-3.5 opacity-60 transition-transform duration-200 {open
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			/>
		</button>

		{#if open}
			<div
				transition:popover
				role="dialog"
				aria-label={$_('toolbar.color')}
				class="bg-base-200 border-base-content/10 shadow-popover rounded-box absolute left-0 z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] border p-3"
			>
				{@render panel()}
			</div>
		{/if}
	</div>
{/if}
