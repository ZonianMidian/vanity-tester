<script lang="ts">
	import type { BadgeSection, Tester } from '#lib/tester/state.svelte.ts';

	import { isRounded, shortName } from './badges';

	import LazyItems from './LazyItems.svelte';
	import Icon from './Icon.svelte';

	let { tester }: { tester: Tester } = $props();

	const query = $derived(tester.query.trim().toLowerCase());

	function label({ provider, channel, badges, owned, total }: BadgeSection): string {
		const name = channel ? `${provider.name}: ${channel}` : provider.name;

		if (query) return `${name} · ${badges.length} matching`;
		if (tester.everything) return `${name} · ${total}`;
		return channel ? `${name} · ${owned} owned` : `${name} · ${owned} of ${total} owned`;
	}

	const isFirst = ({ provider }: BadgeSection, index: number): boolean =>
		tester.badgeSections[index - 1]?.provider.id !== provider.id;

	function clear(provider: string) {
		for (const badge of tester.badges) {
			if (badge.provider === provider) tester.removeBadge(badge);
		}
	}
</script>

<div id="badgesSection">
	{#each tester.badgeSections as section, i (section.key)}
		{const none = $derived(`No ${shortName(section.provider)} Badge`)}
		<div class="badges" role="group" aria-label={label(section)} data-label={label(section)}>
			{#if isFirst(section, i) && none.toLowerCase().includes(query)}
				<button
					type="button"
					class="badge"
					data-badge-name={none}
					aria-label={none}
					onclick={() => clear(section.provider.id)}
				>
					<Icon name="hidden" />
				</button>
			{/if}

			<LazyItems items={section.badges}>
				{#snippet children(badge)}
					{const shown = $derived(tester.display(badge))}
					{const worn = $derived(tester.isWorn(badge))}
					<button
						type="button"
						class={['badge', { selected: worn }]}
						data-badge-name={badge.title}
						aria-label={badge.title}
						aria-pressed={worn}
						onclick={() => worn || tester.toggleBadge(badge)}
					>
						<img
							src={shown.image}
							alt=""
							loading="lazy"
							decoding="async"
							draggable="false"
							class={{ rounded: isRounded(shown) }}
							style:background-color={shown.color}
						/>
					</button>
				{/snippet}
			</LazyItems>
		</div>
	{/each}
</div>
