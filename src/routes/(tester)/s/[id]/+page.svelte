<script lang="ts">
	import { getPreferences } from '#lib/tools/preferences.svelte.ts';
	import { Tester } from '#lib/tester/state.svelte.ts';
	import { wornLines } from '#lib/summary.ts';
	import { untrack } from 'svelte';
	import { _ } from 'svelte-i18n';

	import TesterView from '#lib/components/TesterView.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data } = $props();

	const preferences = getPreferences();

	const shared = $derived(data.shared);

	let current: Tester | undefined;

	const tester = $derived.by(() => {
		const { catalog, user, channel, shared } = data;
		return untrack(
			() => (current = new Tester({ catalog, user, channel, shared }, current, preferences))
		);
	});

	const title = $derived(
		shared.channel
			? $_('seo.share.title_channel', {
					values: { name: shared.name, channel: shared.channel.name }
				})
			: $_('seo.share.title', { values: { name: shared.name } })
	);

	const description = $derived(
		$_('seo.share.description', {
			values: { name: shared.name, count: shared.badges.length }
		})
	);

	const previewDescription = $derived(
		wornLines(
			shared.badges.map((badge) => badge.title),
			shared.paint?.title
		).join('\n')
	);
</script>

<Seo {title} {description} {previewDescription} />

<TesterView {tester} heading={title} {shared} />
