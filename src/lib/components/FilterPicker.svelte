<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import {
		Clapperboard,
		ChevronDown,
		BadgeCheck,
		EyeOff,
		Funnel,
		Layers,
		Images,
		Shirt,
		Image
	} from '@lucide/svelte';
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { releases } from '#lib/utils/releases.ts';
	import { formats } from '#lib/utils/formats.ts';
	import { popover } from '#lib/tools/motion.ts';
	import { usages } from '#lib/utils/usages.ts';
	import { _ } from 'svelte-i18n';

	let { tester, inline = false }: { tester: Tester; inline?: boolean } = $props();

	const usageIcons = { owned: Layers, worn: Shirt };
	const formatIcons = { all: Images, animated: Clapperboard, static: Image };
	const releaseIcons = { all: Images, published: BadgeCheck, unpublished: EyeOff };

	const preferences = getPreferences();

	let open = $state(false);
	let containerEl = $state<HTMLElement>();
	let triggerEl = $state<HTMLElement>();

	const summary = $derived(
		[
			...(tester.onlyWorn ? [$_('toolbar.usage_worn')] : []),
			...(tester.format === 'all' ? [] : [$_(`toolbar.format_${tester.format}`)]),
			...(tester.release === 'all' ? [] : [$_(`toolbar.release_${tester.release}`)])
		].join(', ') || $_('toolbar.format_all')
	);

	function close() {
		open = false;
		triggerEl?.focus();
	}

	function handlePointerDown(event: PointerEvent) {
		if (open && containerEl && !containerEl.contains(event.target as Node)) {
			open = false;
		}
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) close();
	}
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleWindowKeydown} />

{#snippet group<Option extends string>(
	name: string,
	options: readonly Option[],
	icons: Record<Option, typeof Images>,
	current: Option,
	choose: (option: Option) => void
)}
	<div>
		<p class="text-muted mb-2 text-sm font-semibold">{$_(`toolbar.${name}`)}</p>

		<div role="group" aria-label={$_(`toolbar.${name}`)} class="grid grid-cols-2 gap-2">
			{#each options as option (option)}
				{const active = $derived(current === option)}
				{const Icon = $derived(icons[option])}
				<button
					type="button"
					aria-pressed={active}
					class="btn btn-sm press h-auto min-h-9 justify-start gap-2 py-1 text-left leading-tight font-normal sm:min-h-8 {active
						? 'tint'
						: 'btn-surface'} {options.length > 2 ? 'first:col-span-2' : ''}"
					onclick={() => choose(option)}
				>
					<Icon class="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
					{$_(`toolbar.${name}_${option}`)}
				</button>
			{/each}
		</div>
	</div>
{/snippet}

{#snippet list()}
	<div class="space-y-4">
		{#if !tester.showsEverything}
			{@render group('usage', usages, usageIcons, tester.usage, (usage) =>
				preferences.chooseUsage(tester, usage)
			)}
		{/if}
		{@render group('format', formats, formatIcons, tester.format, (format) =>
			preferences.chooseFormat(tester, format)
		)}
		{@render group('release', releases, releaseIcons, tester.release, (release) =>
			preferences.chooseRelease(tester, release)
		)}
	</div>
{/snippet}

{#if inline}
	<div>{@render list()}</div>
{:else}
	<div bind:this={containerEl} class="relative">
		<button
			bind:this={triggerEl}
			type="button"
			class="btn border-base-content/10 press min-h-11 gap-2 font-normal sm:min-h-10 {tester.filtered
				? 'tint tint-info'
				: 'btn-surface'}"
			aria-label="{$_('toolbar.filters')}: {summary}"
			aria-haspopup="dialog"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			<Funnel class="h-4 w-4 opacity-75" aria-hidden="true" />
			<span>{$_('toolbar.filters')}</span>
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
				aria-label={$_('toolbar.filters')}
				class="bg-base-200 border-base-content/10 shadow-popover rounded-box absolute left-0 z-20 mt-1 w-64 max-w-[calc(100vw-2rem)] border p-3"
			>
				{@render list()}
			</div>
		{/if}
	</div>
{/if}
