<script lang="ts">
	import { ColorControl } from '#lib/tools/color-control.svelte.ts';
	import { noAutofill } from '#lib/utils/autofill.ts';
	import { twitchColors } from '#lib/cosmetics.ts';
	import { formats } from '#lib/utils/color.ts';

	let {
		color,
		own = null,
		onchange
	}: { color: string; own?: string | null; onchange: (color: string) => void } = $props();

	let field: HTMLElement;
	let open = $state(false);

	const control = new ColorControl(
		() => color,
		(value) => onchange(value)
	);

	const swatches = $derived(
		own && !twitchColors.includes(own.toUpperCase())
			? [own.toUpperCase(), ...twitchColors]
			: twitchColors
	);

	function closeOnEscape(event: KeyboardEvent) {
		if (!open || event.key !== 'Escape') return;
		event.stopPropagation();
		open = false;
	}
</script>

<svelte:window
	onpointerdown={({ target }) => {
		if (!field.contains(target as Node)) open = false;
	}}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={field} class="color-field" onkeydown={closeOnEscape}>
	<input
		type="text"
		class="text-box"
		aria-label="Color"
		{...noAutofill}
		spellcheck="false"
		value={control.color}
		onclick={() => (open = true)}
		oninput={(event) => control.typeHex(event.currentTarget)}
		onchange={(event) => control.write(event.currentTarget, true)}
	/>
	<button
		type="button"
		class="color-button"
		aria-label="Color picker"
		aria-expanded={open}
		style:background-color={control.color}
		onclick={() => (open = !open)}
	></button>

	{#if open}
		<div class="color-picker" role="dialog" aria-label="Color picker">
			<div
				role="presentation"
				class="color-area"
				style:color={control.pureHue}
				onpointerdown={control.startPicking}
				onpointermove={control.keepPicking}
			>
				<div
					class="color-marker"
					role="slider"
					tabindex="0"
					aria-label="Saturation and brightness"
					aria-valuenow={control.percent.saturation}
					aria-valuetext="Saturation {control.percent.saturation}%, brightness {control
						.percent.brightness}%"
					style:left="{control.hsv.saturation * 100}%"
					style:top="{(1 - control.hsv.value) * 100}%"
					style:background-color={control.color}
					onkeydown={control.handleKeydown}
				></div>
			</div>

			<div class="color-hue">
				<input
					type="range"
					min="0"
					max="360"
					aria-label="Hue"
					value={control.hsv.hue}
					oninput={(event) => control.pick({ hue: event.currentTarget.valueAsNumber })}
				/>
				<div
					style:left="{control.hsv.hue / 3.6}%"
					style:background-color={control.pureHue}
				></div>
			</div>

			<div class="color-value">
				<span style:background-color={control.color}></span>
				<input
					type="text"
					aria-label="Color value"
					{...noAutofill}
					spellcheck="false"
					value={control.text}
					onchange={(event) => control.write(event.currentTarget)}
				/>
			</div>

			<div class="color-formats" role="group" aria-label="Format">
				{#each formats as name (name)}
					<button
						type="button"
						class={{ selected: control.format === name }}
						aria-pressed={control.format === name}
						onclick={() => (control.format = name)}
					>
						{name.toUpperCase()}
					</button>
				{/each}
			</div>

			<div class="color-swatches">
				{#each swatches as swatch (swatch)}
					<button
						type="button"
						class={{ selected: swatch === control.color }}
						title={swatch}
						aria-label={swatch}
						aria-pressed={swatch === control.color}
						style:background-color={swatch}
						onclick={() => onchange(swatch)}
					></button>
				{/each}
			</div>
		</div>
	{/if}
</div>
