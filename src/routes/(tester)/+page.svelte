<script lang="ts">
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { Tester } from '#lib/tester/state.svelte.ts';
	import { untrack } from 'svelte';
	import { _ } from 'svelte-i18n';

	import TesterView from '#lib/components/TesterView.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data } = $props();

	const preferences = getPreferences();

	let current: Tester | undefined;

	const tester = $derived.by(() => {
		const { catalog } = data;
		return untrack(() => (current = new Tester({ catalog }, current, preferences)));
	});
</script>

<Seo title={$_('seo.title')} description={$_('seo.description')} />

<TesterView {tester} heading={$_('seo.title')} />
