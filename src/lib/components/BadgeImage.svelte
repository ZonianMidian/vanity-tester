<script module lang="ts">
	import { SvelteSet } from 'svelte/reactivity';

	const broken = new SvelteSet<string>();
</script>

<script lang="ts">
	import { ImageOff } from '@lucide/svelte';

	let {
		src,
		alt = '',
		color = undefined,
		veiled = false,
		lazy = false,
		class: className = '',
		style = undefined
	}: {
		src: string;
		alt?: string;
		color?: string;
		veiled?: boolean;
		lazy?: boolean;
		class?: string;
		style?: string;
	} = $props();

	let element = $state<HTMLImageElement>();
	let loaded = $state<string>();

	$effect(() => {
		void src;
		if (element?.complete && element.naturalWidth > 0) loaded = src;
		else if (element?.complete) element.src = src;
	});
</script>

<span
	class={['relative inline-flex shrink-0 items-center justify-center', className, { veiled }]}
	{style}
>
	{#if broken.has(src)}
		<ImageOff class="size-3/4 opacity-50" aria-hidden="true" />
	{:else}
		{#if loaded !== src}
			<span class="skeleton absolute inset-0 rounded-[inherit]" aria-hidden="true"></span>
		{/if}

		<img
			bind:this={element}
			loading={lazy ? 'lazy' : undefined}
			{src}
			{alt}
			decoding="async"
			draggable="false"
			class={[
				'still:transition-none relative size-full rounded-[inherit] object-contain transition-[opacity,filter] duration-200',
				{ 'opacity-0': loaded !== src }
			]}
			style:background-color={color}
			onload={(e) => (loaded = e.currentTarget.getAttribute('src') ?? undefined)}
			onerror={(e) => broken.add(e.currentTarget.getAttribute('src') ?? src)}
		/>
	{/if}
</span>
