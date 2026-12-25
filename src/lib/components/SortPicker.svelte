<script lang="ts">
	import {
		ArrowDownNarrowWide,
		ArrowDownWideNarrow,
		ArrowDownAZ,
		ArrowDownZA,
		ArrowUpDown,
		ChevronDown
	} from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { type SortMode, sortModes } from '#lib/utils/sort.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { _ } from 'svelte-i18n';

	let { inline = false }: { inline?: boolean } = $props();

	const icons = {
		default: ArrowUpDown,
		'name-asc': ArrowDownAZ,
		'name-desc': ArrowDownZA,
		'users-desc': ArrowDownWideNarrow,
		'users-asc': ArrowDownNarrowWide
	};

	const preferences = getPreferences();

	let open = $state(false);
	let containerEl = $state<HTMLElement>();
	let triggerEl = $state<HTMLElement>();

	const CurrentIcon = $derived(icons[preferences.sort]);

	const getLabel = (mode: SortMode): string => $_(`toolbar.sort_${mode.replace('-', '_')}`);

	function close() {
		open = false;
		triggerEl?.focus();
	}

	function handlePointerDown(event: PointerEvent) {
		if (open && containerEl && !containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) close();
	}
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleWindowKeydown} />

{#snippet list()}
	<p class="text-muted mb-2 text-sm font-semibold">{$_('toolbar.sort')}</p>

	<div role="group" aria-label={$_('toolbar.sort')} class="grid grid-cols-2 gap-2">
		{#each sortModes as mode (mode)}
			{const active = $derived(preferences.sort === mode)}
			{const Icon = $derived(icons[mode])}
			<button
				type="button"
				aria-pressed={active}
				class="btn btn-sm press h-auto min-h-9 justify-start gap-2 py-1 text-left leading-tight font-normal first:col-span-2 sm:min-h-8 {active
					? 'tint'
					: 'btn-surface'}"
				onclick={() => {
					preferences.chooseSort(mode);
					if (!inline) close();
				}}
			>
				<Icon class="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
				{getLabel(mode)}
			</button>
		{/each}
	</div>
{/snippet}

{#if inline}
	<div>{@render list()}</div>
{:else}
	<div bind:this={containerEl} class="relative">
		<button
			bind:this={triggerEl}
			type="button"
			class="btn border-base-content/10 press min-h-11 gap-2 font-normal sm:min-h-10 {preferences.sort ===
			'default'
				? 'btn-surface'
				: 'tint tint-info'}"
			aria-label="{$_('toolbar.sort')}: {getLabel(preferences.sort)}"
			aria-haspopup="dialog"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			{#key preferences.sort}
				<span class="animate-icon-pop inline-flex">
					<CurrentIcon class="h-4 w-4 opacity-75" aria-hidden="true" />
				</span>
			{/key}
			<span>{$_('toolbar.sort')}</span>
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
				aria-label={$_('toolbar.sort')}
				class="bg-base-200 border-base-content/10 shadow-popover rounded-box absolute left-0 z-20 mt-1 w-80 max-w-[calc(100vw-2rem)] border p-3"
			>
				{@render list()}
			</div>
		{/if}
	</div>
{/if}
