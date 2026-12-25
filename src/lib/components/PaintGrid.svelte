<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';
	import type { Paint } from '#lib/types/cosmetics.ts';
	import type { Snippet } from 'svelte';

	import { observeVisibility } from '#lib/components/visibility.ts';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { DEFAULT_NAME, paintCss } from '#lib/cosmetics.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { Check } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	import UserCount from '#lib/components/UserCount.svelte';
	import ShowMore from '#lib/components/ShowMore.svelte';
	import Marquee from '#lib/components/Marquee.svelte';

	const BATCH = 60;

	let {
		paints,
		tester,
		actions
	}: { paints: Paint[]; tester: Tester; actions?: Snippet<[Paint]> } = $props();

	const preferences = getPreferences();

	const list = $derived(`${paints.length} ${paints[0]?.ref}`);
	let limit = $derived.by(() => {
		void list;
		return BATCH;
	});
	let inView = $state<Record<string, boolean>>({});

	const ownName = $derived(tester.name || DEFAULT_NAME);

	const hasImages = ({ style }: Paint) => style.image.includes('url(');

	const lazy = (paint: Paint) => (node: HTMLElement) =>
		hasImages(paint)
			? observeVisibility(node, (visible) => (inView[paint.ref] = visible))
			: undefined;
</script>

<div class="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
	{#each paints.slice(0, limit) as paint, i (paint.ref)}
		{const selected = $derived(tester.paint?.ref === paint.ref)}
		{const owned = $derived(tester.marksOwned && tester.owns(paint))}
		<div class="stagger relative" style:--i={i}>
			<button
				type="button"
				aria-pressed={selected}
				class="focus-visible:outline-accent press flex h-full w-full min-w-0 cursor-pointer flex-col items-center justify-center rounded-lg px-3 py-5 {actions
					? 'pt-9'
					: ''} ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 {selected
					? 'bg-primary/20 hover:bg-primary/25 ring-ink-primary/70'
					: 'bg-base-300 hover:bg-base-content/10 ring-transparent'}"
				onclick={() => tester.togglePaint(paint)}
				{@attach tooltip(() => tester.describePaint(paint))}
				{@attach lazy(paint)}
			>
				<Marquee
					text={preferences.paintNames ? paint.title : ownName}
					class="paint-text text-center text-lg font-extrabold"
					style={paintCss(
						!hasImages(paint) || inView[paint.ref] ? paint : null,
						tester.color
					)}
				/>
				{#if !preferences.paintNames}
					<span class="sr-only">{paint.title}</span>
				{/if}
				{#if preferences.counts && paint.count !== undefined}
					<span class="mt-1"><UserCount count={paint.count} compact /></span>
				{/if}
				{#if owned}
					<span class="sr-only">{$_('section.owned')}</span>
				{/if}
			</button>
			{#if owned}
				<Check
					class="text-ink-success pointer-events-none absolute top-2 right-2 z-10 h-5 w-5 p-0.5"
					aria-hidden="true"
				/>
			{/if}
			{#if actions}
				<div class="absolute top-1 right-1 flex gap-1">{@render actions(paint)}</div>
			{/if}
		</div>
	{/each}
</div>

<ShowMore remaining={Math.max(0, paints.length - limit)} onmore={() => (limit += BATCH)} />
