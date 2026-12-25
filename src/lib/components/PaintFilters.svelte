<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { motionKeyframes, outlineId } from '#lib/cosmetics.ts';

	let { tester }: { tester: Tester } = $props();

	const styles = $derived(
		[
			...tester.providers.flatMap((provider) => provider.paints),
			...(tester.user?.paints ?? []),
			...tester.paints
		].map((paint) => paint.style)
	);
	const outlines = $derived([...new Set(styles.flatMap((style) => style.outline ?? []))]);
	const keyframes = $derived(motionKeyframes(styles));
</script>

{#if keyframes}
	<svelte:element this={'style'}>{keyframes}</svelte:element>
{/if}

<svg width="0" height="0" class="absolute" aria-hidden="true">
	{#each outlines as color (color)}
		<filter id={outlineId(color)} x="-20%" y="-20%" width="140%" height="150%">
			<feMorphology in="SourceAlpha" operator="dilate" radius="1" result="line" />
			<feOffset in="line" dy="2" result="shadow" />
			<feMerge result="shape">
				<feMergeNode in="line" />
				<feMergeNode in="shadow" />
			</feMerge>
			<feFlood flood-color={color} />
			<feComposite in2="shape" operator="in" result="outline" />
			<feMerge>
				<feMergeNode in="outline" />
				<feMergeNode in="SourceGraphic" />
			</feMerge>
		</filter>
	{/each}
</svg>
