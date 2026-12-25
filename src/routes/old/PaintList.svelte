<script lang="ts">
	import type { PaintSection, Tester } from '#lib/tester/state.svelte.ts';
	import type { Paint } from '#lib/types/cosmetics.ts';

	import { observeVisibility } from '#lib/components/visibility.ts';
	import { paintCss } from '#lib/cosmetics.ts';
	import { shortName } from './badges';

	import LazyItems from './LazyItems.svelte';

	let { tester }: { tester: Tester } = $props();

	let inView = $state<Record<string, boolean>>({});

	const query = $derived(tester.query.trim().toLowerCase());

	function label({ provider, paints, owned, total }: PaintSection): string {
		const name = `${provider.name} Paints`;

		if (query) return `${name} · ${paints.length} matching`;
		return tester.everything ? `${name} · ${total}` : `${name} · ${owned} of ${total} owned`;
	}

	const hasImages = ({ style }: Paint): boolean => style.image.includes('url(');

	const lazy = (paint: Paint) => (node: HTMLElement) =>
		hasImages(paint)
			? observeVisibility(node, (visible) => (inView[paint.ref] = visible))
			: undefined;

	function clear() {
		if (tester.paint) tester.togglePaint(tester.paint);
	}
</script>

<div id="paintsSection">
	{#each tester.paintSections as section (section.key)}
		{const none = $derived(`No ${shortName(section.provider)} Paint`)}
		<div class="paints" role="group" aria-label={label(section)} data-label={label(section)}>
			{#if none.toLowerCase().includes(query)}
				<div class={['paintContainer', { selected: !tester.paint }]}>
					<button
						type="button"
						class="paint text-effect"
						style={paintCss(null, tester.color)}
						onclick={clear}
					>
						{none}
					</button>
				</div>
			{/if}

			<LazyItems items={section.paints}>
				{#snippet children(paint)}
					{const worn = $derived(tester.paint?.ref === paint.ref)}
					{const visible = $derived(!hasImages(paint) || inView[paint.ref])}
					<div class={['paintContainer', { selected: worn }]} {@attach lazy(paint)}>
						<button
							type="button"
							class="paint text-effect"
							aria-pressed={worn}
							style={paintCss(visible ? paint : null, tester.color)}
							onclick={() => worn || tester.togglePaint(paint)}
						>
							{paint.title}
						</button>
					</div>
				{/snippet}
			</LazyItems>
		</div>
	{/each}
</div>
