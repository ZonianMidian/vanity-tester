<script lang="ts" generics="Item extends { ref: string }">
	import type { Snippet } from 'svelte';

	const BATCH = 100;
	const MARGIN = '1000px 0px';

	let { items, children }: { items: Item[]; children: Snippet<[Item]> } = $props();

	let limit = $state(BATCH);

	function loadMore(node: HTMLElement) {
		const observer = new IntersectionObserver(
			([{ isIntersecting }]) => {
				if (isIntersecting) limit += BATCH;
			},
			{ rootMargin: MARGIN }
		);

		observer.observe(node);
		return () => observer.disconnect();
	}
</script>

{#each items.slice(0, limit) as item (item.ref)}
	{@render children(item)}
{/each}

{#if limit < items.length}
	{#key limit}
		<div class="more" {@attach loadMore}></div>
	{/key}
{/if}
