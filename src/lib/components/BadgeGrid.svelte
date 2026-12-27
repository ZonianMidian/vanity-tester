<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';
	import type { Badge } from '#lib/types/cosmetics.ts';
	import type { Snippet } from 'svelte';

	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { number, _ } from 'svelte-i18n';
	import { Check } from '@lucide/svelte';

	import BadgeImage from '#lib/components/BadgeImage.svelte';
	import UserCount from '#lib/components/UserCount.svelte';
	import ShowMore from '#lib/components/ShowMore.svelte';
	import Marquee from '#lib/components/Marquee.svelte';

	const BATCH = 63;

	let {
		badges,
		tester,
		actions
	}: { badges: Badge[]; tester: Tester; actions?: Snippet<[Badge]> } = $props();

	const preferences = getPreferences();

	const list = $derived(`${badges.length} ${badges[0]?.ref}`);
	let limit = $derived.by(() => {
		void list;
		return BATCH;
	});
</script>

<div class="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-4 lg:grid-cols-7 xl:grid-cols-9">
	{#each badges.slice(0, limit) as badge, i (badge.ref)}
		{const shown = $derived(tester.display(badge))}
		{const worn = $derived(tester.isWorn(badge))}
		{const owned = $derived(tester.marksOwned && tester.owns(badge))}
		<div class="stagger relative" style:--i={i}>
			<button
				type="button"
				aria-pressed={worn}
				aria-label={[
					badge.title,
					preferences.counts &&
						badge.count !== undefined &&
						$_('section.users', {
							values: { count: badge.count, amount: $number(badge.count) }
						}),
					owned && $_('section.owned')
				]
					.filter(Boolean)
					.join(', ')}
				class="focus-visible:outline-accent press relative flex h-full w-full min-w-0 cursor-pointer flex-col items-center rounded-lg px-2 py-5 {actions
					? 'pt-9'
					: ''} ring-2 focus-visible:outline-2 focus-visible:outline-offset-2 {worn
					? 'bg-primary/20 hover:bg-primary/25 ring-ink-primary/70'
					: 'bg-base-300 hover:bg-base-content/10 ring-transparent'}"
				onclick={() => tester.toggleBadge(badge)}
				{@attach tooltip(() => tester.describe(badge))}
			>
				<BadgeImage
					lazy
					src={shown.image}
					alt={badge.title}
					color={shown.color}
					veiled={tester.isVeiled(badge)}
					class="aspect-square w-full max-w-16 {shown.color
						? 'rounded-lg'
						: 'rounded-xs'}"
				/>
				<Marquee text={badge.title} class="mt-1 text-center text-sm font-medium" />
				{#if preferences.counts && badge.count !== undefined}
					<span class="mt-1"><UserCount count={badge.count} compact /></span>
				{/if}
			</button>
			{#if owned}
				<Check
					class="text-ink-success pointer-events-none absolute top-2 right-2 z-10 h-5 w-5 p-0.5"
					aria-hidden="true"
				/>
			{/if}
			{#if actions}
				<div class="absolute top-1 right-1 flex gap-1">{@render actions(badge)}</div>
			{/if}
		</div>
	{/each}
</div>

<ShowMore remaining={Math.max(0, badges.length - limit)} onmore={() => (limit += BATCH)} />
