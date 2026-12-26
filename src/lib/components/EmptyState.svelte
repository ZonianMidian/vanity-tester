<script lang="ts">
	import type { Tester } from '#lib/tester/state.svelte.ts';

	import { Palette, SearchX, Layers, Award, Shirt } from '@lucide/svelte';
	import { _ } from 'svelte-i18n';

	let {
		tester,
		tab,
		onShowProviders,
		onShowOwned,
		onShowEverything
	}: {
		tester: Tester;
		tab: 'badges' | 'paints';
		onShowProviders: () => void;
		onShowOwned: () => void;
		onShowEverything: () => void;
	} = $props();

	const query = $derived(tester.query.trim());
</script>

<div
	class="bg-base-100 rounded-box animate-rise flex flex-col items-center justify-center gap-3 px-6 py-12 text-center wrap-anywhere"
>
	{#if query}
		<span class="bg-warning/12 text-ink-warning rounded-full p-3">
			<SearchX class="h-7 w-7" aria-hidden="true" />
		</span>
		<p class="text-base font-medium">
			{$_('empty.search_title', { values: { query } })}
		</p>
		<button
			type="button"
			class="btn btn-sm btn-primary press"
			onclick={() => (tester.query = '')}
		>
			{$_('toolbar.search_clear')}
		</button>
	{:else if tester.providers.length > 0 && tester.hidden.size === tester.providers.length}
		<span class="bg-secondary/12 text-ink-secondary rounded-full p-3">
			<Layers class="h-7 w-7" aria-hidden="true" />
		</span>
		<p class="text-base font-medium">{$_('empty.all_hidden')}</p>
		<button type="button" class="btn btn-sm btn-primary press" onclick={onShowProviders}>
			{$_('toolbar.providers_all')}
		</button>
	{:else if tester.user && !tester.everything && !tester.filtered}
		<span class="bg-info/12 text-ink-info rounded-full p-3">
			{#if tab === 'badges'}
				<Award class="h-7 w-7" aria-hidden="true" />
			{:else}
				<Palette class="h-7 w-7" aria-hidden="true" />
			{/if}
		</span>
		<p class="text-base font-medium">
			{tab === 'badges'
				? $_('empty.no_owned_badges', { values: { user: tester.user.user.name } })
				: $_('empty.no_owned_paints', { values: { user: tester.user.user.name } })}
		</p>
		<button type="button" class="btn btn-sm btn-primary press" onclick={onShowEverything}>
			{$_('empty.show_everything')}
		</button>
	{:else if tester.onlyWorn && tester.format === 'all' && tester.release === 'all'}
		<span class="bg-info/12 text-ink-info rounded-full p-3">
			<Shirt class="h-7 w-7" aria-hidden="true" />
		</span>
		<p class="text-base font-medium">
			{$_(tab === 'badges' ? 'empty.no_worn_badges' : 'empty.no_worn_paints')}
		</p>
		<button type="button" class="btn btn-sm btn-primary press" onclick={onShowOwned}>
			{$_('empty.show_owned')}
		</button>
	{:else}
		<p class="text-muted text-sm">{$_('empty.nothing')}</p>
	{/if}
</div>
