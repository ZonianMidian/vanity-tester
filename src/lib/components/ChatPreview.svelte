<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import {
		arrangeBadges,
		type Preset,
		showsPaint,
		getPreset,
		presets
	} from '#lib/presets/index.ts';
	import { readableColor, DEFAULT_NAME, paintCss, slotKey } from '#lib/cosmetics.ts';
	import { MessageSquare, ChevronDown, Layers, Moon, Sun } from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { tooltip } from '#lib/tools/tooltip.svelte.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { page } from '$app/state';
	import { _ } from 'svelte-i18n';
	import { tick } from 'svelte';

	import BadgeImage from '#lib/components/BadgeImage.svelte';

	let { tester, background = $bindable() }: { tester: Tester; background?: 'dark' | 'light' } =
		$props();

	const preferences = getPreferences();
	const listId = $props.id();
	const preset = $derived(getPreset(preferences.preset));
	const nameOf = (option: Preset): string => (option.id === 'all' ? $_('chat.all') : option.name);
	let open = $state(false);
	let containerEl = $state<HTMLElement>();
	let triggerEl = $state<HTMLButtonElement>();

	const isDark = $derived((background ?? page.data.theme) !== 'light');

	const badges = $derived(
		arrangeBadges(preset, tester.worn).map((badge) =>
			preset.channelBadges ? tester.display(badge) : badge
		)
	);
	const paint = $derived(
		tester.paints.find(({ provider }) => showsPaint(preset, provider)) ?? null
	);

	const color = $derived(
		lightDark(
			readableColor(tester.color, preset.light.background, 4.5),
			readableColor(tester.color, preset.dark.background, 4.5)
		)
	);

	const messageStyle = $derived(
		[
			`font-family: ${preset.font}`,
			`font-size: ${length(preset.fontSize)}`,
			`line-height: ${length(preset.lineHeight)}`,
			`background-color: ${lightDark(preset.light.background, preset.dark.background)}`,
			`color: ${lightDark(preset.light.text, preset.dark.text)}`,
			...(background ? [`color-scheme: ${background}`] : [])
		].join('; ')
	);

	function length(value: number | string): string {
		return typeof value === 'number' ? `${value}px` : value;
	}

	function lightDark(light: string, dark: string): string {
		return `light-dark(${light}, ${dark})`;
	}

	function choose(next: Preset) {
		preferences.choosePreset(next.id);
		track('preset', { value: next.id });
		open = false;
		triggerEl?.focus();
	}

	async function openPresets() {
		open = true;
		await tick();
		containerEl?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
	}

	function moveFocus(event: KeyboardEvent) {
		const options = containerEl?.querySelectorAll<HTMLButtonElement>('[role="option"]');
		if (!options?.length) return;
		const index = Array.from(options).findIndex((item) => item === event.currentTarget);
		const next: Record<string, number> = {
			ArrowDown: Math.min(index + 1, options.length - 1),
			ArrowUp: Math.max(index - 1, 0),
			Home: 0,
			End: options.length - 1
		};
		if (next[event.key] === undefined) return;
		event.preventDefault();
		options[next[event.key]].focus();
	}

	function closeOutside(event: Event) {
		if (open && containerEl && !containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			open = false;
			triggerEl?.focus();
		}
	}
</script>

<svelte:window
	onpointerdown={closeOutside}
	onfocusin={closeOutside}
	onkeydown={handleWindowKeydown}
/>

<section aria-labelledby="chat-title" class="bg-base-100 rounded-xl p-3 sm:p-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 id="chat-title" class="text-xl font-semibold">{$_('chat.title')}</h2>

		<div class="flex w-full gap-2 sm:w-auto">
			<div bind:this={containerEl} class="relative min-w-0 flex-1">
				<button
					bind:this={triggerEl}
					type="button"
					class="btn btn-surface w-full justify-between font-normal [--surface:var(--color-base-200)] sm:w-72"
					aria-label={`${$_('chat.preset')}: ${nameOf(preset)}`}
					aria-haspopup="listbox"
					aria-expanded={open}
					aria-controls={open ? listId : undefined}
					onclick={() => (open ? (open = false) : openPresets())}
					onkeydown={(event) => {
						if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
							event.preventDefault();
							void openPresets();
						}
					}}
				>
					<span class="flex min-w-0 items-center gap-2">
						{@render logo(preset)}
						<span class="truncate">{nameOf(preset)}</span>
					</span>
					<ChevronDown
						class="h-4 w-4 shrink-0 opacity-60 transition-transform duration-200 {open
							? 'rotate-180'
							: ''}"
						aria-hidden="true"
					/>
				</button>

				{#if open}
					<ul
						transition:popover
						id={listId}
						role="listbox"
						aria-label={$_('chat.preset')}
						class="menu bg-base-200 border-base-content/10 shadow-popover rounded-box absolute right-0 z-20 mt-1 max-h-80 w-full flex-nowrap overflow-y-auto border p-2 sm:w-72"
					>
						<li class="text-muted px-3 py-2 text-sm font-medium" aria-hidden="true">
							{$_('chat.preset')}
						</li>
						{#each presets as option (option.id)}
							{const active = $derived(option.id === preset.id)}
							<li role="none">
								<button
									type="button"
									role="option"
									tabindex="-1"
									onkeydown={moveFocus}
									aria-selected={active}
									class={active ? 'tint tint-info' : ''}
									onclick={() => choose(option)}
								>
									{@render logo(option)}
									{nameOf(option)}
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>

			<button
				type="button"
				aria-label={$_('chat.background')}
				aria-pressed={isDark}
				class={[
					'btn btn-square btn-surface swap swap-rotate [--surface:var(--color-base-200)]',
					{ 'swap-active': isDark }
				]}
				onclick={() => (background = isDark ? 'light' : 'dark')}
				{@attach tooltip(() => ({ title: $_('chat.background') }))}
			>
				<Sun class="swap-off h-5 w-5" aria-hidden="true" />
				<Moon class="swap-on h-5 w-5" aria-hidden="true" />
			</button>
		</div>
	</div>

	<div
		class="border-base-content/10 mt-4 rounded-lg border px-4 py-3 wrap-break-word"
		style={messageStyle}
	>
		{#each badges as badge (slotKey(badge))}
			<span
				class="mr-1 inline-block align-middle"
				{@attach tooltip(() => {
					const { title, description, image, color, count } = badge;
					return { ...tester.describe(badge), title, description, image, color, count };
				})}
			>
				<BadgeImage
					src={badge.image}
					alt={badge.title}
					color={badge.color}
					veiled={tester.isVeiled(badge)}
					class="align-top {badge.color ? 'rounded-xs' : ''}"
					style="height: {preset.badgeSize}px; width: {preset.badgeSize}px"
				/>
			</span>
		{/each}<span
			class="paint-text inline-block max-w-full align-middle font-bold wrap-anywhere"
			style={paintCss(paint, color)}
			{@attach tooltip(() => paint && tester.describePaint(paint))}
		>
			{tester.name || DEFAULT_NAME}
		</span><span class="align-middle">
			: {preset.id === 'all'
				? $_('chat.message_all')
				: $_('chat.message', { values: { chat: preset.name } })}
		</span>
	</div>
</section>

{#snippet logo({ id, logo: src }: Preset)}
	{#if id === 'all'}
		<Layers class="h-5 w-5 opacity-70" aria-hidden="true" />
	{:else if src}
		<img {src} alt="" width="20" height="20" loading="lazy" class="h-5 w-5 object-contain" />
	{:else}
		<MessageSquare class="h-5 w-5 opacity-70" aria-hidden="true" />
	{/if}
{/snippet}
