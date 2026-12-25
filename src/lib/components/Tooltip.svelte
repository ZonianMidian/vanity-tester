<script lang="ts">
	import { tooltipState, TOOLTIP_ID } from '#lib/tools/tooltip.svelte.ts';

	import BadgeImage from '#lib/components/BadgeImage.svelte';
	import UserCount from '#lib/components/UserCount.svelte';

	const GAP = 8;
	const MARGIN = 8;

	let element = $state<HTMLElement>();
	let position = $state({ x: 0, y: 0 });

	const current = $derived(tooltipState.current);
	const content = $derived(current?.content());

	$effect(() => {
		if (!element || !current || !content) return;

		element.showPopover();

		const anchor = current.anchor.getBoundingClientRect();
		const { offsetWidth: width, offsetHeight: height } = element;
		const { clientWidth, clientHeight } = document.documentElement;

		const x = anchor.left + anchor.width / 2 - width / 2;
		const above = anchor.top - height - GAP;
		const below = anchor.bottom + GAP;
		const fits = above >= MARGIN || below + height > clientHeight - MARGIN;

		position = {
			x: Math.max(MARGIN, Math.min(x, clientWidth - width - MARGIN)),
			y: Math.max(MARGIN, fits ? above : below)
		};

		return () => element?.hidePopover();
	});

	function handlePointerDown(event: PointerEvent) {
		if (current && !current.anchor.contains(event.target as Node)) tooltipState.close();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') tooltipState.close();
	}
</script>

<svelte:window
	onpointerdown={handlePointerDown}
	onkeydown={handleKeydown}
	onscrollcapture={() => tooltipState.close()}
	onresize={() => tooltipState.close()}
/>

<div
	bind:this={element}
	id={TOOLTIP_ID}
	role="tooltip"
	popover="manual"
	class="tooltip-card bg-base-300 text-base-content border-base-content/10 rounded-box shadow-popover pointer-events-none fixed inset-auto m-0 w-max max-w-[min(18rem,calc(100vw-1rem))] border p-3"
	style="left: {position.x}px; top: {position.y}px"
>
	{#if content}
		<div class="flex items-center gap-3">
			{#if content.image}
				<BadgeImage
					src={content.image}
					color={content.color}
					class="size-14 {content.color ? 'rounded-md' : ''}"
				/>
			{/if}
			<div class="min-w-0 space-y-0.5">
				<p class="text-sm leading-snug font-semibold wrap-break-word">{content.title}</p>
				{#if content.description}
					<p class="text-muted text-xs leading-snug wrap-break-word">
						{content.description}
					</p>
				{/if}
				{#if content.count !== undefined}
					<UserCount count={content.count} />
				{/if}
				{#if content.note}
					<p class="text-muted text-xs font-medium wrap-break-word">
						<span class={content.custom ? 'text-ink-mauve' : undefined}>
							{content.note}
						</span>
						{#if content.channel}
							<span aria-hidden="true"> · </span>
							<span class="text-ink-info">{content.channel}</span>
						{/if}
					</p>
				{/if}
			</div>
		</div>
	{/if}
</div>
