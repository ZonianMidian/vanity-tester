<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { MAX_NAME_LENGTH, DEFAULT_NAME, paintCss } from '#lib/cosmetics.ts';
	import { noAutofill, cssString } from '#lib/utils/autofill.ts';
	import { isRounded } from './badges';
	import { onMount } from 'svelte';

	const MAX_SIZE = 70;
	const INPUT_PADDING = 4;

	let {
		tester,
		disabled,
		oninput,
		onenter
	}: {
		tester: Tester;
		disabled: boolean;
		oninput: (value: string) => void;
		onenter: () => void;
	} = $props();

	let input: HTMLInputElement;
	let screen = $state(0);
	let font = $state('');
	let dragged = $state<number | null>(null);
	let target = $state<number | null>(null);
	let ratios = $state<Record<string, number>>({});

	const shownName = $derived(tester.name || DEFAULT_NAME);

	onMount(() => {
		const { fontWeight, fontFamily } = getComputedStyle(input);
		document.fonts.ready.then(() => (font = `${fontWeight} 100px ${fontFamily}`));
	});

	const text = $derived.by(() => {
		const context = font ? document.createElement('canvas').getContext('2d') : null;
		if (!context) return null;

		context.font = font;
		const { width, fontBoundingBoxAscent, fontBoundingBoxDescent } =
			context.measureText(shownName);
		return {
			width: width / 100,
			height: (fontBoundingBoxAscent + fontBoundingBoxDescent) / 100
		};
	});

	const size = $derived.by(() => {
		const full = { badge: MAX_SIZE, name: MAX_SIZE };
		if (!screen || !text) return full;

		const small = screen < 1024;
		const limit = small ? 40 : MAX_SIZE;
		const badges = tester.badges.reduce((sum, { image }) => sum + (ratios[image] ?? 1), 0);
		const margins = tester.badges.length * (small ? 5 : 10) + INPUT_PADDING;
		const space = screen - (small ? 20 : 50) - margins;

		if (badges * limit + text.width * MAX_SIZE <= space) return full;
		if (!badges) return { ...full, name: space / text.width };

		const badge = Math.min(limit, space / (badges + text.width / text.height));
		return { badge, name: badge / text.height };
	});

	function drop(event: DragEvent) {
		if (dragged === null) return;
		event.preventDefault();

		if (target === null) tester.removeBadge(tester.badges[dragged]);
		else tester.moveBadge(dragged, target);
		dragged = target = null;
	}
</script>

<svelte:window
	bind:innerWidth={screen}
	ondragover={(event) => dragged !== null && event.preventDefault()}
	ondrop={drop}
/>

<div id="visualizer">
	<div id="allUserBadges">
		{#each tester.badges as badge, i (badge.ref)}
			<div
				class="userBadge"
				role="img"
				aria-label={badge.title}
				draggable="true"
				style:opacity={target === i ? 0.5 : 1}
				ondragstart={(event) => {
					dragged = i;
					if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
				}}
				ondragenter={() => (target = i === dragged ? null : i)}
				ondragleave={(event) => {
					const inside = event.currentTarget.contains(event.relatedTarget as Node | null);
					if (!inside && target === i) target = null;
				}}
				ondragend={() => (dragged = target = null)}
			>
				<img
					src={badge.image}
					alt=""
					title={badge.title}
					draggable="false"
					class={{ rounded: isRounded(badge) }}
					style:height="{size.badge}px"
					style:background-color={badge.color}
					onload={(event) => {
						const { naturalWidth, naturalHeight } =
							event.currentTarget as HTMLImageElement;
						ratios[badge.image] = naturalWidth / naturalHeight || 1;
					}}
				/>
			</div>
		{/each}
	</div>

	<span class="name-field" style:font-size="{size.name}px">
		<input
			bind:this={input}
			type="text"
			id="editText"
			class="text-effect"
			aria-label="Display name"
			maxlength={MAX_NAME_LENGTH}
			{...noAutofill}
			spellcheck="false"
			value={tester.name}
			{disabled}
			style="{paintCss(tester.paint, tester.color)}; font-size: {size.name}px; width: {text
				? `${text.width * size.name}px`
				: `${shownName.length}ch`}"
			oninput={(event) => {
				oninput(event.currentTarget.value);
				event.currentTarget.value = tester.name;
			}}
			onkeydown={({ key }) => key === 'Enter' && onenter()}
		/>
		{#if !tester.name}
			<span
				class={['name-placeholder text-effect', { blank: tester.blank }]}
				style={paintCss(tester.paint, tester.color)}
				style:--placeholder={cssString(DEFAULT_NAME)}
				aria-hidden="true"
			></span>
		{/if}
	</span>
</div>
