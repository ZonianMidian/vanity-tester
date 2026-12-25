<script lang="ts">
	import type { CustomPaintLayer } from '#lib/types/cosmetics.ts';

	import { MoveHorizontal, Trash2, Plus } from '@lucide/svelte';
	import { toHexColor, MAX_STOPS } from '#lib/custom.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { _ } from 'svelte-i18n';

	import ColorField from '#lib/components/custom/ColorField.svelte';

	let { stops = $bindable() }: { stops: CustomPaintLayer['stops'] } = $props();

	let bar = $state<HTMLElement>();
	let dragging = $state<number | null>(null);

	const gradient = $derived.by(() => {
		const list = stops.map(({ at, color }) => `${toHexColor(color)} ${at * 100}%`);
		if (list.length === 1) list.push(list[0]);
		return list.length ? `linear-gradient(90deg, ${list.join(', ')})` : 'none';
	});

	const round = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;

	function positionOf(event: PointerEvent): number {
		const rect = bar!.getBoundingClientRect();
		return round((event.clientX - rect.left) / rect.width);
	}

	function nearestColor(at: number): number {
		return stops.reduce((best, stop) =>
			Math.abs(stop.at - at) < Math.abs(best.at - at) ? stop : best
		).color;
	}

	function sort() {
		stops = stops.toSorted((a, b) => a.at - b.at);
	}

	function add(at = 0.5) {
		if (stops.length >= MAX_STOPS) return;
		stops = [...stops, { at: round(at), color: stops.length ? nearestColor(at) : -1 }];
		sort();
	}

	function grab(event: PointerEvent, index: number) {
		event.stopPropagation();
		dragging = index;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function drag(event: PointerEvent, index: number) {
		if (dragging === index) stops[index].at = positionOf(event);
	}

	function release() {
		if (dragging === null) return;
		dragging = null;
		sort();
	}

	function nudge(event: KeyboardEvent, index: number) {
		const step = event.shiftKey ? 0.1 : 0.01;
		const changes: Record<string, number> = {
			ArrowLeft: -step,
			ArrowDown: -step,
			ArrowRight: step,
			ArrowUp: step,
			Home: -1,
			End: 1
		};
		const change = changes[event.key];
		if (change === undefined) return;

		event.preventDefault();
		stops[index].at = round(stops[index].at + change);
	}
</script>

<div class="space-y-3">
	<div class="px-3">
		<div
			bind:this={bar}
			role="presentation"
			class="checkerboard rounded-field relative h-7 touch-none {stops.length < MAX_STOPS
				? 'cursor-copy'
				: ''}"
			onpointerdown={(e) => add(positionOf(e))}
		>
			<div
				class="rounded-field border-base-content/15 absolute inset-0 border"
				style:background-image={gradient}
			></div>
			{#each stops as stop, i (i)}
				<span
					role="slider"
					tabindex="0"
					aria-label={$_('custom.stop', { values: { number: i + 1 } })}
					aria-valuemin={0}
					aria-valuemax={100}
					aria-valuenow={Math.round(stop.at * 1000) / 10}
					aria-valuetext={`${Math.round(stop.at * 1000) / 10}%`}
					class="focus-visible:outline-accent absolute top-1/2 size-6 -translate-1/2 cursor-grab rounded-full border-2 border-white shadow-sm ring-1 ring-black/40 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 {dragging ===
					i
						? 'z-10 cursor-grabbing'
						: ''}"
					style:left="{stop.at * 100}%"
					style:background-color={toHexColor(stop.color)}
					onpointerdown={(e) => grab(e, i)}
					onpointermove={(e) => drag(e, i)}
					onpointerup={release}
					onpointercancel={release}
					onkeydown={(e) => nudge(e, i)}
					onkeyup={sort}
				></span>
			{/each}
		</div>
	</div>

	<ul class="space-y-2">
		{#each stops as stop, i (i)}
			{const stopLabel = $derived($_('custom.stop', { values: { number: i + 1 } }))}
			<li class="flex flex-wrap items-center gap-2">
				<ColorField
					label={stopLabel}
					color={stop.color}
					onchange={(color) => (stops[i].color = color)}
				/>
				<label class="input input-sm btn-surface w-24 gap-1 px-2">
					<MoveHorizontal class="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
					<span class="sr-only">
						{stopLabel} · {$_('custom.position')}
					</span>
					<input
						type="number"
						class="min-w-0 flex-1 text-right tabular-nums"
						min="0"
						max="100"
						step="any"
						value={Math.round(stop.at * 1000) / 10}
						oninput={(e) => {
							const next = e.currentTarget.valueAsNumber;
							if (Number.isFinite(next)) stops[i].at = round(next / 100);
						}}
						onchange={sort}
					/>
					<span class="text-muted text-xs">%</span>
				</label>
				<button
					type="button"
					class="btn btn-ghost btn-sm btn-square hover:bg-base-content/10 ml-auto hover:border-transparent"
					aria-label={$_('custom.delete', { values: { title: stopLabel } })}
					{@attach tooltip(() => ({
						title: $_('custom.delete', { values: { title: stopLabel } })
					}))}
					disabled={stops.length <= 1}
					onclick={() => (stops = stops.filter((_, other) => other !== i))}
				>
					<Trash2 class="h-4 w-4" aria-hidden="true" />
				</button>
			</li>
		{/each}
	</ul>

	<button
		type="button"
		class="btn btn-sm btn-surface gap-1.5 font-normal"
		disabled={stops.length >= MAX_STOPS}
		onclick={() => add()}
	>
		<Plus class="h-4 w-4" aria-hidden="true" />
		{$_('custom.add_stop')}
	</button>
</div>
