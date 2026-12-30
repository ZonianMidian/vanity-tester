<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { MAX_NAME_LENGTH, DEFAULT_NAME, paintCss, slotKey } from '#lib/cosmetics.ts';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { noAutofill, cssString } from '#lib/utils/autofill.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { animated, leave } from '#lib/tools/motion.ts';
	import { untrack, tick } from 'svelte';
	import { _ } from 'svelte-i18n';

	import BadgeImage from '#lib/components/BadgeImage.svelte';

	let {
		tester,
		theme,
		height = $bindable()
	}: { tester: Tester; theme?: 'dark' | 'light'; height?: number } = $props();

	const preferences = getPreferences();

	let badgeButtons = $state<(HTMLButtonElement | null)[]>([]);
	let dragIndex = $state<number | null>(null);
	let dragStart = $state<{ x: number; y: number; index: number; pointerId: number } | null>(null);
	let suppressClick = false;

	const displayName = $derived(tester.name || DEFAULT_NAME);
	const nameStyle = $derived(paintCss(tester.paint, preferences.nameColor(tester.color)));
	const badgeCount = $derived(tester.badges.length);

	/** Softens the swap when a different badge or paint takes the same place */
	const softSwap = (current: () => string | undefined) => (node: HTMLElement) => {
		let last = untrack(current);

		$effect(() => {
			const next = current();
			if (next === last) return;
			last = next;
			if (!animated()) return;
			node.animate([{ opacity: 0.35 }, {}], {
				duration: 260,
				easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
			});
		});
	};

	function handlePointerDown(event: PointerEvent, index: number) {
		if (event.button !== 0 && event.pointerType === 'mouse') return;
		dragStart = { x: event.clientX, y: event.clientY, index, pointerId: event.pointerId };
		dragIndex = null;
	}

	function handlePointerMove(event: PointerEvent) {
		if (!dragStart || event.pointerId !== dragStart.pointerId) return;

		if (dragIndex === null) {
			const dist = Math.hypot(event.clientX - dragStart.x, event.clientY - dragStart.y);
			if (dist < 6) return;
			dragIndex = dragStart.index;
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		}

		for (let i = 0; i < tester.badges.length; i++) {
			if (i === dragIndex) continue;
			const rect = badgeButtons[i]?.getBoundingClientRect();
			if (!rect) continue;
			if (
				event.clientX >= rect.left &&
				event.clientX <= rect.right &&
				event.clientY >= rect.top &&
				event.clientY <= rect.bottom
			) {
				tester.moveBadge(dragIndex, i);
				dragIndex = i;
				break;
			}
		}
	}

	function finishDrag(event: PointerEvent) {
		if (!dragStart || event.pointerId !== dragStart.pointerId) return;
		if (dragIndex !== null) {
			suppressClick = true;
			const el = event.currentTarget as HTMLElement;
			if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
		}
		dragStart = null;
		dragIndex = null;
	}

	function handleBadgeClick(index: number) {
		if (suppressClick) {
			suppressClick = false;
			return;
		}
		const badge = tester.badges[index];
		if (badge) tester.removeBadge(badge);
	}

	async function handleBadgeKeydown(event: KeyboardEvent, index: number) {
		if (event.key === 'ArrowLeft' && index > 0) {
			event.preventDefault();
			tester.moveBadge(index, index - 1);
			await tick();
			badgeButtons[index - 1]?.focus();
		} else if (event.key === 'ArrowRight' && index < tester.badges.length - 1) {
			event.preventDefault();
			tester.moveBadge(index, index + 1);
			await tick();
			badgeButtons[index + 1]?.focus();
		} else if (event.key === 'Backspace' || event.key === 'Delete') {
			event.preventDefault();
			const badge = tester.badges[index];
			if (badge) tester.removeBadge(badge);
		}
	}
</script>

<div
	class="bg-neutral before:bg-neutral after:bg-neutral sticky top-18 z-30 before:absolute before:inset-x-0 before:bottom-full before:h-2 after:absolute after:inset-x-0 after:top-full after:-z-10 after:h-2"
>
	<section
		bind:offsetHeight={height}
		data-theme={theme}
		aria-label={$_('preview.region')}
		class="bg-base-100 rounded-box border-base-content/10 border shadow-sm"
	>
		<div class="preview-stage px-3 py-3 sm:px-4">
			<div
				class="flex flex-wrap items-center justify-center gap-1 sm:gap-2"
				style="--badges: {badgeCount}"
			>
				{#if badgeCount > 0}
					<div
						role="group"
						aria-label={$_('preview.badges_label')}
						class="flex flex-wrap items-center justify-center gap-1 sm:gap-2"
					>
						{#each tester.badges as badge, i (slotKey(badge))}
							<button
								type="button"
								bind:this={badgeButtons[i]}
								out:leave
								class="animate-badge-in focus-visible:outline-accent still:transition-none relative flex shrink-0 cursor-grab items-center justify-center overflow-hidden transition-[transform,opacity] focus-visible:outline-2 focus-visible:outline-offset-2 active:cursor-grabbing {badge.color
									? 'rounded-md'
									: 'rounded-xs'} {dragIndex === i
									? 'ring-primary z-10 ring-2'
									: 'hover:opacity-80'}"
								style="width: clamp(1.5rem, calc(10.5cqi - var(--badges) * 0.4cqi), 3.125rem); height: clamp(1.5rem, calc(10.5cqi - var(--badges) * 0.4cqi), 3.125rem); touch-action: none;"
								aria-label={$_('preview.badge_hint', {
									values: { title: badge.title }
								})}
								onpointerdown={(e) => handlePointerDown(e, i)}
								onpointermove={handlePointerMove}
								onpointerup={finishDrag}
								onpointercancel={finishDrag}
								onclick={() => handleBadgeClick(i)}
								onkeydown={(e) => handleBadgeKeydown(e, i)}
								{@attach softSwap(() => badge.ref)}
								{@attach tooltip(() => tester.describeWorn(badge))}
							>
								<BadgeImage
									src={badge.image}
									alt={badge.title}
									color={badge.color}
									veiled={tester.isVeiled(badge)}
									class="size-full"
								/>
							</button>
						{/each}
					</div>
				{/if}

				<div
					{@attach softSwap(() => tester.paint?.ref)}
					{@attach tooltip(() => tester.paint && tester.describePaint(tester.paint))}
					class="inline-grid max-w-full items-center"
					style="font-size: clamp(1.375rem, calc(9cqi - var(--badges) * 0.25cqi), 3.125rem); line-height: 1.15;"
				>
					<input
						type="text"
						size={1}
						value={tester.name}
						maxlength={MAX_NAME_LENGTH}
						{...noAutofill}
						spellcheck="false"
						aria-label={$_('preview.name_label')}
						style={nameStyle}
						class="paint-text caret-base-content focus-visible:outline-accent relative col-start-1 row-start-1 w-0 min-w-full rounded-sm bg-transparent px-1 text-center font-extrabold outline-none focus-visible:outline-2"
						oninput={(e) => tester.setName(e.currentTarget.value)}
					/>
					<span
						class={[
							'paint-text pointer-events-none col-start-1 row-start-1 truncate px-1 text-center font-extrabold whitespace-pre before:content-(--text)',
							{ invisible: tester.name }
						]}
						style={tester.blank ? 'background-color: var(--muted)' : nameStyle}
						style:--text={cssString(displayName)}
						aria-hidden="true"
					></span>
				</div>
			</div>
		</div>
	</section>
</div>
