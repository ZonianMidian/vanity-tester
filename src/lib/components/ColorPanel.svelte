<script lang="ts">
	import { ColorControl } from '#lib/tools/color-control.svelte.ts';
	import { noAutofill } from '#lib/utils/autofill.ts';
	import { formats } from '#lib/utils/color.ts';
	import { _ } from 'svelte-i18n';

	let { color, onchange }: { color: string; onchange: (color: string) => void } = $props();

	const control = new ColorControl(
		() => color,
		(next) => onchange(next)
	);
</script>

<div class="space-y-3">
	<div
		role="presentation"
		class="rounded-field relative h-36 cursor-crosshair touch-none"
		style="background: linear-gradient(transparent, #000), linear-gradient(90deg, #fff, {control.pureHue})"
		onpointerdown={control.startPicking}
		onpointermove={control.keepPicking}
	>
		<div
			role="slider"
			tabindex="0"
			aria-label={$_('toolbar.color_area')}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={control.percent.saturation}
			aria-valuetext={$_('toolbar.color_area_value', { values: control.percent })}
			class="focus-visible:outline-accent absolute h-4 w-4 -translate-1/2 rounded-full border-2 border-white shadow-sm ring-1 ring-black/40 focus-visible:outline-2 focus-visible:outline-offset-2"
			style="left: {control.hsv.saturation * 100}%; top: {(1 - control.hsv.value) *
				100}%; background-color: {control.color}"
			onkeydown={control.handleKeydown}
		></div>
	</div>

	<div class="px-2 py-1">
		<div
			class="relative h-3 rounded-full bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)]"
		>
			<input
				type="range"
				min="0"
				max="360"
				value={control.hsv.hue}
				aria-label={$_('toolbar.color_hue')}
				class="peer absolute -inset-x-2 -inset-y-1.5 h-6 w-[calc(100%+1rem)] cursor-pointer opacity-0"
				oninput={(e) => control.pick({ hue: e.currentTarget.valueAsNumber })}
			/>
			<div
				class="peer-focus-visible:outline-accent pointer-events-none absolute top-1/2 h-4 w-4 -translate-1/2 rounded-full border-2 border-white shadow-sm ring-1 ring-black/40 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
				style="left: {control.hsv.hue / 3.6}%; background-color: {control.pureHue}"
			></div>
		</div>
	</div>

	<div class="space-y-2">
		<div
			role="group"
			aria-label={$_('toolbar.color_format')}
			class="bg-base-100 rounded-field grid grid-cols-3 gap-1 p-1"
		>
			{#each formats as format (format)}
				<button
					type="button"
					aria-pressed={control.format === format}
					class="btn btn-xs border-0 uppercase {control.format === format
						? 'tint'
						: 'btn-ghost text-muted'}"
					onclick={() => (control.format = format)}
				>
					{format}
				</button>
			{/each}
		</div>

		<label class="input input-sm btn-surface w-full gap-2">
			<span
				class="border-base-content/25 h-4 w-4 shrink-0 rounded-xs border"
				style="background-color: {control.color}"
				aria-hidden="true"
			></span>
			<input
				type="text"
				value={control.text}
				spellcheck="false"
				{...noAutofill}
				aria-label={$_('toolbar.color_value')}
				class="min-w-0 flex-1 font-mono"
				oninput={(e) => control.typeHex(e.currentTarget)}
				onchange={(e) => control.write(e.currentTarget)}
			/>
		</label>
	</div>
</div>
