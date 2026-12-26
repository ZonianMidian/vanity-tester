<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import {
		SlidersHorizontal,
		ChevronsDownUp,
		RotateCcw,
		Eraser,
		Search,
		Share2,
		Plus
	} from '@lucide/svelte';
	import { segmented, animated, easeOut } from '#lib/tools/motion.ts';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { debounce } from '#lib/utils/debounce.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { MAX_CUSTOM } from '#lib/custom.ts';
	import { Tween } from 'svelte/motion';
	import { untrack } from 'svelte';
	import { _ } from 'svelte-i18n';

	import OverridesToggle from '#lib/components/OverridesToggle.svelte';
	import ProviderFilter from '#lib/components/ProviderFilter.svelte';
	import MobileOptions from '#lib/components/MobileOptions.svelte';
	import FilterPicker from '#lib/components/FilterPicker.svelte';
	import ColorPicker from '#lib/components/ColorPicker.svelte';
	import SortPicker from '#lib/components/SortPicker.svelte';
	import TextField from '#lib/components/TextField.svelte';

	let {
		tester,
		tab,
		onTabChange,
		hasPaints,
		badgeCount,
		paintCount,
		onShare,
		onCreate,
		onCollapse
	}: {
		tester: Tester;
		tab: 'badges' | 'paints';
		onTabChange: (next: 'badges' | 'paints') => void;
		hasPaints: boolean;
		badgeCount: number;
		paintCount: number;
		onShare: () => void;
		onCreate: () => void;
		/** `null` when every section is closed */
		onCollapse: (() => void) | null;
	} = $props();

	const preferences = getPreferences();

	let mobileOptions = $state<MobileOptions>();

	const COUNT_MS = 300;
	const shownBadges = new Tween(
		untrack(() => badgeCount),
		{ easing: easeOut }
	);
	const shownPaints = new Tween(
		untrack(() => paintCount),
		{ easing: easeOut }
	);

	function updateCount(counter: Tween<number>, count: number) {
		const delta = Math.abs(count - untrack(() => counter.current));
		void counter.set(count, { duration: delta > 1 && animated() ? COUNT_MS : 0 });
	}
	$effect(() => {
		updateCount(shownBadges, badgeCount);
	});
	$effect(() => {
		updateCount(shownPaints, paintCount);
	});

	const trackSearch = debounce((value: string) => {
		if (value) track('search', { value });
	}, 2000);

	$effect(() => () => trackSearch.cancel());

	const activeFilterCount = $derived(
		Number(preferences.sort !== 'default') +
			Number(tester.format !== 'all') +
			Number(tester.release !== 'all') +
			Number(tester.onlyWorn) +
			Number(tester.hidden.size > 0) +
			Number(tester.overridden.length > 0 && !tester.overrides)
	);

	const full = $derived(tester.custom.isFull(tab));
	const createLabel = $derived(
		$_(tab === 'badges' ? 'custom.create_badge' : 'custom.create_paint')
	);
	const createHint = () => ({
		title: createLabel,
		description: $_('custom.limit', { values: { max: MAX_CUSTOM } })
	});

	function create() {
		if (!full) onCreate();
	}

	function setEverything(next: boolean) {
		if (tester.everything === next) return;
		tester.everything = next;
		track('vanity-mode', { mode: next ? 'all' : 'owned' });
	}
</script>

<div class="space-y-4">
	<div class="flex flex-wrap items-center gap-2">
		<div
			role="group"
			aria-label={$_('toolbar.view_label')}
			class="bg-base-100 rounded-field relative inline-flex p-1"
			{@attach segmented}
		>
			<span
				data-pill
				hidden
				aria-hidden="true"
				class="bg-primary/18 rounded-field absolute inset-y-1 left-0 transition-transform"
			></span>
			{@render tabButton('badges', $_('toolbar.badges'), shownBadges.current)}
			{#if hasPaints}
				{@render tabButton('paints', $_('toolbar.paints'), shownPaints.current)}
			{/if}
		</div>

		{#if tester.user}
			<div
				role="group"
				aria-label={$_('toolbar.mode_label')}
				class="bg-base-100 rounded-field relative inline-flex p-1"
				{@attach segmented}
			>
				<span
					data-pill
					hidden
					aria-hidden="true"
					class="bg-info/18 rounded-field absolute inset-y-1 left-0 transition-transform"
				></span>
				<button
					type="button"
					aria-pressed={!tester.everything}
					class="btn btn-sm press border-0 {!tester.everything
						? 'tint tint-info in-data-sliding:bg-transparent'
						: 'btn-ghost text-muted'}"
					onclick={() => setEverything(false)}
				>
					{$_('toolbar.owned')}
				</button>
				<button
					type="button"
					aria-pressed={tester.everything}
					class="btn btn-sm press border-0 {tester.everything
						? 'tint tint-info in-data-sliding:bg-transparent'
						: 'btn-ghost text-muted'}"
					onclick={() => setEverything(true)}
				>
					{$_('toolbar.everything')}
				</button>
			</div>
		{/if}

		<div class="hidden items-center gap-1.5 md:ml-auto md:flex">
			{#if onCollapse}
				<button
					type="button"
					class="btn btn-ghost hover:bg-base-content/10 group press gap-2 hover:border-transparent"
					aria-label={$_('toolbar.collapse')}
					{@attach tooltip(() => ({
						title: $_('toolbar.collapse'),
						description: $_('toolbar.collapse_hint')
					}))}
					onclick={onCollapse}
				>
					<ChevronsDownUp class="nudge h-4 w-4 [--nudge-y:-2px]" aria-hidden="true" />
					<span class="hidden lg:inline">{$_('toolbar.collapse')}</span>
				</button>
			{/if}

			<button
				type="button"
				class="btn btn-ghost hover:bg-base-content/10 group press gap-2 hover:border-transparent"
				aria-label={$_('toolbar.reset')}
				disabled={!tester.canReset}
				{@attach tooltip(() => ({
					title: $_('toolbar.reset'),
					description: $_('toolbar.reset_hint')
				}))}
				onclick={() => tester.reset()}
			>
				<RotateCcw class="nudge h-4 w-4 [--nudge-rotate:-50deg]" aria-hidden="true" />
				<span class="hidden lg:inline">{$_('toolbar.reset')}</span>
			</button>

			<button
				type="button"
				class="btn btn-ghost hover:bg-base-content/10 group press gap-2 hover:border-transparent"
				aria-label={$_('toolbar.clear')}
				disabled={!tester.canClear}
				{@attach tooltip(() => ({
					title: $_('toolbar.clear'),
					description: $_('toolbar.clear_hint')
				}))}
				onclick={() => tester.clear()}
			>
				<Eraser
					class="nudge h-4 w-4 [--nudge-rotate:-12deg] [--nudge-x:-1px]"
					aria-hidden="true"
				/>
				<span class="hidden lg:inline">{$_('toolbar.clear')}</span>
			</button>

			<button type="button" class="btn btn-primary group press gap-2" onclick={onShare}>
				<Share2 class="nudge h-4 w-4 [--nudge-x:2px] [--nudge-y:-2px]" aria-hidden="true" />
				<span>{$_('toolbar.share')}</span>
			</button>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-2">
		<TextField
			class="min-w-48 flex-1 md:max-w-sm md:min-w-64"
			type="search"
			icon={Search}
			label={$_('toolbar.search')}
			clearLabel={$_('toolbar.search_clear')}
			bind:value={tester.query}
			oninput={(e) => trackSearch(e.currentTarget.value.trim())}
			onclear={() => trackSearch.cancel()}
		/>

		<div class="hidden flex-wrap items-center gap-2 md:flex">
			<ColorPicker {tester} />
			<ProviderFilter {tester} />
			<SortPicker />
			<FilterPicker {tester} />
			{#if tester.overridden.length > 0}
				<OverridesToggle {tester} />
			{/if}
		</div>

		<button
			type="button"
			class="btn btn-surface group press hidden gap-2 font-normal md:ml-auto md:inline-flex {full
				? 'cursor-not-allowed opacity-50'
				: ''}"
			aria-disabled={full}
			{@attach full && tooltip(createHint)}
			onclick={create}
		>
			<Plus class="nudge h-4 w-4 [--nudge-rotate:90deg]" aria-hidden="true" />
			{createLabel}
		</button>

		<div class="ml-auto flex shrink-0 items-center gap-1.5 md:hidden">
			<button
				type="button"
				class="btn btn-surface press relative gap-1.5 font-normal"
				onclick={() => mobileOptions?.open()}
			>
				<SlidersHorizontal class="h-4 w-4" aria-hidden="true" />
				<span class="max-[379px]:sr-only">{$_('toolbar.filters')}</span>
				{#if activeFilterCount > 0}
					<span class="badge badge-primary badge-xs animate-pop tabular-nums">
						{activeFilterCount}
					</span>
				{/if}
			</button>

			<button
				type="button"
				class="btn btn-surface btn-square press {full
					? 'cursor-not-allowed opacity-50'
					: ''}"
				aria-label={createLabel}
				aria-disabled={full}
				{@attach full && tooltip(createHint)}
				onclick={create}
			>
				<Plus class="h-4 w-4" aria-hidden="true" />
			</button>

			<button
				type="button"
				class="btn btn-primary btn-square press"
				aria-label={$_('toolbar.share')}
				onclick={onShare}
			>
				<Share2 class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>
	</div>
</div>

<MobileOptions bind:this={mobileOptions} {tester} {onCollapse} />

{#snippet tabButton(value: 'badges' | 'paints', label: string, count: number)}
	{const active = $derived(tab === value)}
	<button
		type="button"
		aria-pressed={active}
		class="btn btn-sm press gap-1.5 border-0 {active
			? 'tint in-data-sliding:bg-transparent'
			: 'btn-ghost'}"
		onclick={() => onTabChange(value)}
	>
		<span>{label}</span>
		<span
			class="text-xs leading-none font-semibold tabular-nums transition-colors {active
				? 'text-ink-primary'
				: 'text-ink-secondary'}"
		>
			{Math.round(count)}
		</span>
	</button>
{/snippet}
