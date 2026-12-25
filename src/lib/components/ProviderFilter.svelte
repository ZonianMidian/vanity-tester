<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { GripVertical, ChevronDown, RotateCcw, Layers, Check } from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { animated, popover, pop } from '#lib/tools/motion.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { flip } from 'svelte/animate';
	import { _ } from 'svelte-i18n';
	import { tick } from 'svelte';

	let {
		tester,
		inline = false
	}: {
		tester: Tester;
		inline?: boolean;
	} = $props();

	const preferences = getPreferences();

	let open = $state(false);
	let containerEl = $state<HTMLElement>();
	let triggerEl = $state<HTMLButtonElement>();
	let brokenLogos = $state<Record<string, boolean>>({});
	let listEl = $state<HTMLElement>();
	let rows = $state<Record<string, HTMLElement>>({});
	let handles = $state<Record<string, HTMLButtonElement>>({});
	let dragging = $state<{ id: string; pointerId: number } | null>(null);
	let announcement = $state('');
	let pointerY = 0;
	let frame = 0;

	const hintId = $props.id();

	const total = $derived(tester.providers.length);
	const visibleCount = $derived(total - tester.hidden.size);

	function handleWindowClick(event: MouseEvent) {
		if (open && containerEl && !containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function move(from: number, to: number) {
		preferences.moveProvider(tester, from, to);
		const provider = tester.providers[to];
		announcement = $_('toolbar.providers_moved', {
			values: { name: provider.name, position: to + 1, total }
		});
	}

	function startDrag(event: PointerEvent, id: string) {
		if (event.button !== 0 && event.pointerType === 'mouse') return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		dragging = { id, pointerId: event.pointerId };
		pointerY = event.clientY;
		frame = requestAnimationFrame(scrollNearEdges);
	}

	function keepDragging(event: PointerEvent) {
		if (dragging?.pointerId !== event.pointerId) return;
		pointerY = event.clientY;
		reorder();
	}

	function stopDrag(event: PointerEvent) {
		if (dragging?.pointerId !== event.pointerId) return;
		dragging = null;
		cancelAnimationFrame(frame);
	}

	function reorder() {
		if (!listEl || !dragging) return;
		const y = pointerY - listEl.getBoundingClientRect().top + listEl.scrollTop;
		const from = tester.providers.findIndex(({ id }) => id === dragging?.id);
		const to = tester.providers.findIndex(({ id }) => {
			const row = rows[id];
			return row && y >= row.offsetTop && y < row.offsetTop + row.offsetHeight;
		});
		if (to !== -1 && to !== from) move(from, to);
	}

	function scrollingParent(element: HTMLElement): HTMLElement | null {
		for (let node: HTMLElement | null = element; node; node = node.parentElement) {
			const { overflowY } = getComputedStyle(node);
			if (/auto|scroll/.test(overflowY) && node.scrollHeight > node.clientHeight) return node;
		}
		return null;
	}

	function scrollNearEdges() {
		if (!listEl || !dragging) return;
		const parent = scrollingParent(listEl);
		const { top, bottom } = parent?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
		const step = pointerY < top + 32 ? -6 : pointerY > bottom - 32 ? 6 : 0;
		if (step) {
			if (parent) parent.scrollTop += step;
			else scrollBy(0, step);
			reorder();
		}
		frame = requestAnimationFrame(scrollNearEdges);
	}

	async function handleHandleKeydown(event: KeyboardEvent, index: number) {
		const targets: Record<string, number> = {
			ArrowUp: index - 1,
			ArrowDown: index + 1,
			Home: 0,
			End: total - 1
		};
		const to = targets[event.key];
		if (to === undefined) return;
		event.preventDefault();
		if (to < 0 || to >= total || to === index) return;
		const { id } = tester.providers[index];
		move(index, to);
		await tick();
		handles[id]?.focus();
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			open = false;
			triggerEl?.focus();
		}
	}
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleWindowKeydown} />

{#snippet list()}
	<p class="text-muted mb-1 text-sm font-semibold tabular-nums">
		{$_('toolbar.providers')}
		<span class="text-ink-secondary">({visibleCount}/{total})</span>
	</p>
	<p id={hintId} class="text-muted mb-2 text-xs">
		{$_('toolbar.providers_order_hint')}
	</p>
	<p class="sr-only" aria-live="polite">{announcement}</p>

	<div class="mb-3 grid grid-cols-2 gap-2">
		<button
			type="button"
			class="btn btn-sm btn-surface h-auto min-h-8 py-1 leading-tight font-medium wrap-anywhere whitespace-normal"
			disabled={tester.hidden.size === 0}
			onclick={() => preferences.showProviders(tester, true)}
		>
			{$_('toolbar.providers_all')}
		</button>
		<button
			type="button"
			class="btn btn-sm btn-surface h-auto min-h-8 py-1 leading-tight font-medium wrap-anywhere whitespace-normal"
			disabled={visibleCount === 0}
			onclick={() => preferences.showProviders(tester, false)}
		>
			{$_('toolbar.providers_none')}
		</button>
		<button
			type="button"
			class="btn btn-sm btn-surface col-span-2 h-auto min-h-8 gap-1.5 py-1 leading-tight font-medium"
			disabled={!tester.customOrder}
			onclick={() => preferences.resetOrder(tester)}
		>
			<RotateCcw class="h-3.5 w-3.5" aria-hidden="true" />
			{$_('toolbar.providers_order_reset')}
		</button>
	</div>

	<div
		bind:this={listEl}
		class="relative grid grid-cols-1 gap-1 {inline ? '' : 'max-h-72 overflow-y-auto p-1'}"
	>
		{#each tester.providers as provider, index (provider.id)}
			{const active = $derived(!tester.hidden.has(provider.id))}
			{const moveLabel = $derived(
				$_('toolbar.providers_move', { values: { name: provider.name } })
			)}
			<div
				bind:this={rows[provider.id]}
				animate:flip={{ duration: animated() ? 150 : 0 }}
				class="rounded-field flex items-center gap-1 {dragging?.id === provider.id
					? 'bg-base-300 relative z-10 shadow-sm'
					: ''}"
			>
				<button
					type="button"
					role="checkbox"
					aria-checked={active}
					class="btn btn-sm press min-w-0 flex-1 justify-start gap-2 font-normal {active
						? 'btn-surface'
						: 'btn-ghost text-muted'}"
					onclick={() => preferences.showProviders(tester, !active, [provider.id])}
				>
					<span
						aria-hidden="true"
						class="flex h-4 w-4 shrink-0 items-center justify-center rounded-xs border transition-colors {active
							? 'bg-primary border-primary text-primary-content'
							: 'border-base-content/30'}"
					>
						{#if active}
							<span in:pop class="flex">
								<Check class="h-3 w-3" aria-hidden="true" />
							</span>
						{/if}
					</span>

					{#if provider.logo && !brokenLogos[provider.id]}
						<img
							src={provider.logo}
							alt=""
							width="16"
							height="16"
							loading="lazy"
							class="h-4 w-4 shrink-0 object-contain"
							onerror={() => (brokenLogos[provider.id] = true)}
						/>
					{/if}

					<span class="min-w-0 truncate text-sm">{provider.name}</span>
				</button>
				<button
					bind:this={handles[provider.id]}
					type="button"
					class="btn btn-ghost btn-sm btn-square shrink-0 touch-none {dragging?.id ===
					provider.id
						? 'cursor-grabbing'
						: 'cursor-grab'}"
					aria-label={moveLabel}
					{@attach tooltip(() => ({ title: moveLabel }))}
					aria-describedby={hintId}
					onpointerdown={(event) => startDrag(event, provider.id)}
					onpointermove={keepDragging}
					onpointerup={stopDrag}
					onpointercancel={stopDrag}
					onkeydown={(event) => handleHandleKeydown(event, index)}
				>
					<GripVertical class="h-4 w-4 opacity-60" aria-hidden="true" />
				</button>
			</div>
		{/each}
	</div>
{/snippet}

{#if inline}
	<div>{@render list()}</div>
{:else}
	<div bind:this={containerEl} class="relative">
		<button
			bind:this={triggerEl}
			type="button"
			class="btn btn-surface press gap-2 font-normal"
			aria-haspopup="dialog"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<Layers class="h-4 w-4 opacity-75" aria-hidden="true" />
			<span>{$_('toolbar.providers')}</span>
			{#if tester.hidden.size > 0}
				<span class="text-ink-secondary animate-pop text-sm font-medium tabular-nums">
					{visibleCount}/{total}
				</span>
			{/if}
			<ChevronDown
				class="h-3.5 w-3.5 opacity-60 transition-transform duration-200 {open
					? 'rotate-180'
					: ''}"
				aria-hidden="true"
			/>
		</button>

		{#if open}
			<div
				transition:popover
				role="dialog"
				aria-label={$_('toolbar.providers')}
				class="bg-base-200 border-base-content/10 shadow-popover rounded-box absolute left-0 z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] border p-3"
			>
				{@render list()}
			</div>
		{/if}
	</div>
{/if}
