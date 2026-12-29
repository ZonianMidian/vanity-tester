<script lang="ts">
	import type {
		CustomLayerRepeat,
		CustomPaintLayer,
		CustomLayerType
	} from '#lib/types/cosmetics.ts';
	import type { UploadSession } from '#lib/tester/uploads.svelte.ts';

	import {
		parseImageUrl,
		layerRepeats,
		textureImage,
		createLayer,
		layerTypes
	} from '#lib/custom.ts';
	import { ArrowDown, ArrowUp, Trash, Link } from '@lucide/svelte';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { _ } from 'svelte-i18n';

	import GradientStops from '#lib/components/custom/GradientStops.svelte';
	import ImageUpload from '#lib/components/custom/ImageUpload.svelte';
	import Slider from '#lib/components/custom/Slider.svelte';
	import TextField from '#lib/components/TextField.svelte';

	let {
		layer = $bindable(),
		uploads,
		index,
		count,
		onmove,
		onremove
	}: {
		layer: CustomPaintLayer;
		uploads: UploadSession;
		index: number;
		count: number;
		onmove: (to: number) => void;
		onremove: () => void;
	} = $props();

	const repeatLabels: Record<CustomLayerRepeat, string> = {
		'no-repeat': 'custom.repeats.none',
		repeat: 'custom.repeats.all',
		'repeat-x': 'custom.x',
		'repeat-y': 'custom.y',
		round: 'custom.repeats.round',
		space: 'custom.repeats.space'
	};

	let url = $derived(layer.image_url);
	const invalid = $derived(url.trim() !== '' && !parseImageUrl(url));
	let broken = $state(false);
	const urlErrorId = $props.id();
	const layerLabel = $derived($_('custom.layer', { values: { number: index + 1 } }));

	$effect(() => {
		broken = false;
		if (layer.function !== 'URL' || !layer.image_url) return;

		const probe = new Image();
		probe.onerror = () => (broken = true);
		probe.src = textureImage(layer.image_url);

		return () => {
			probe.onerror = null;
		};
	});

	function changeType(type: CustomLayerType) {
		layer.function = type;
		if (type !== 'URL' && layer.stops.length === 0) layer.stops = createLayer().stops;
	}

	function imageTarget() {
		const edited = layer;
		return (value: string) => (edited.image_url = value);
	}

	function commitUrl() {
		layer.image_url = parseImageUrl(url) ?? '';
	}
</script>

<div class="bg-base-100 rounded-box space-y-4 p-3 sm:p-4">
	<div class="flex flex-wrap items-center gap-2">
		<span class="shrink-0 text-sm font-semibold tabular-nums">{layerLabel}</span>
		<select
			class="select select-sm btn-surface min-w-0 flex-1 basis-32"
			aria-label={layerLabel}
			value={layer.function}
			onchange={(e) => changeType(e.currentTarget.value as CustomLayerType)}
		>
			{#each layerTypes as type (type)}
				<option value={type}>{$_(`custom.types.${type}`)}</option>
			{/each}
		</select>
		<div class="ml-auto flex shrink-0">
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-square hover:bg-base-content/10 group press hover:border-transparent"
				aria-label={$_('custom.move_up')}
				{@attach tooltip(() => ({ title: $_('custom.move_up') }))}
				disabled={index === 0}
				onclick={() => onmove(index - 1)}
			>
				<ArrowUp class="nudge h-4 w-4 [--nudge-y:-2px]" aria-hidden="true" />
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-square hover:bg-base-content/10 group press hover:border-transparent"
				aria-label={$_('custom.move_down')}
				{@attach tooltip(() => ({ title: $_('custom.move_down') }))}
				disabled={index === count - 1}
				onclick={() => onmove(index + 1)}
			>
				<ArrowDown class="nudge h-4 w-4 [--nudge-y:2px]" aria-hidden="true" />
			</button>
			<button
				type="button"
				class="btn btn-ghost btn-sm btn-square hover:bg-base-content/10 hover:border-transparent"
				aria-label={$_('custom.delete', { values: { title: layerLabel } })}
				{@attach tooltip(() => ({
					title: $_('custom.delete', { values: { title: layerLabel } })
				}))}
				onclick={onremove}
			>
				<Trash class="h-4 w-4" aria-hidden="true" />
			</button>
		</div>
	</div>

	{#if layer.function === 'URL'}
		<div class="space-y-2">
			<TextField
				clearOnEscape={false}
				class="input-sm w-full"
				type="url"
				icon={Link}
				label={$_('custom.image_url')}
				clearLabel={$_('common.clear')}
				aria-invalid={invalid || broken || undefined}
				aria-describedby={invalid || broken ? urlErrorId : undefined}
				bind:value={url}
				onchange={commitUrl}
				onclear={commitUrl}
			/>
			{#if invalid || broken}
				<p id={urlErrorId} role="alert" class="text-ink-error text-xs">
					{$_(invalid ? 'custom.invalid_url' : 'custom.broken_image')}
				</p>
			{/if}
			<ImageUpload {uploads} kind="paint" url={layer.image_url} target={imageTarget} />
		</div>
	{:else}
		{#if layer.function === 'LINEAR_GRADIENT'}
			<Slider
				label={$_('custom.angle')}
				value={layer.angle}
				min={0}
				max={360}
				unit="°"
				onchange={(angle) => (layer.angle = Math.round(angle))}
			/>
		{:else if layer.function === 'RADIAL_GRADIENT'}
			<div class="flex items-center gap-3">
				<span class="text-muted text-sm">{$_('custom.shape')}</span>
				<div
					role="group"
					aria-label={$_('custom.shape')}
					class="bg-base-200 rounded-field inline-flex p-1"
				>
					{#each ['circle', 'ellipse'] as const as shape (shape)}
						<button
							type="button"
							aria-pressed={layer.shape === shape}
							class="btn btn-xs border-0 {layer.shape === shape
								? 'tint'
								: 'btn-ghost text-muted'}"
							onclick={() => (layer.shape = shape)}
						>
							{$_(`custom.shapes.${shape}`)}
						</button>
					{/each}
				</div>
			</div>
		{/if}

		<label class="flex cursor-pointer items-center gap-2 text-sm">
			<input
				type="checkbox"
				class="toggle toggle-sm toggle-primary"
				bind:checked={layer.repeat}
			/>
			{$_('custom.repeat_gradient')}
		</label>

		<GradientStops bind:stops={layer.stops} />
	{/if}

	<details>
		<summary
			class="text-muted hover:text-base-content cursor-pointer text-sm font-medium select-none"
		>
			{$_('custom.layout')}
		</summary>
		<div class="mt-3 space-y-3">
			<label class="flex items-center gap-3">
				<span class="text-muted text-sm">{$_('custom.tiling')}</span>
				<select
					class="select select-sm btn-surface min-w-0 flex-1"
					bind:value={layer.canvas_repeat}
				>
					{#each layerRepeats as repeat (repeat)}
						<option value={repeat}>{$_(repeatLabels[repeat])}</option>
					{/each}
				</select>
			</label>
			<Slider
				label={$_('custom.x')}
				value={layer.at[0]}
				min={-100}
				max={100}
				scale={100}
				unit="%"
				onchange={(x) => (layer.at[0] = x)}
			/>
			<Slider
				label={$_('custom.y')}
				value={layer.at[1]}
				min={-100}
				max={100}
				scale={100}
				unit="%"
				onchange={(y) => (layer.at[1] = y)}
			/>
			<Slider
				label={$_('custom.width')}
				value={layer.size[0]}
				min={5}
				max={300}
				scale={100}
				unit="%"
				onchange={(width) => (layer.size[0] = width)}
			/>
			<Slider
				label={$_('custom.height')}
				value={layer.size[1]}
				min={5}
				max={300}
				scale={100}
				unit="%"
				onchange={(height) => (layer.size[1] = height)}
			/>
		</div>
	</details>
</div>
