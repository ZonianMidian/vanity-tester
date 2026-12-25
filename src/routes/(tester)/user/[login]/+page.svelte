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
		const { catalog, user, channel } = data;
		return untrack(
			() => (current = new Tester({ catalog, user, channel }, current, preferences))
		);
	});

	const userName = $derived(data.user?.user.name ?? '');
	const channelName = $derived(data.channel?.channel.name ?? null);

	const title = $derived(
		channelName
			? $_('seo.user.title_channel', { values: { user: userName, channel: channelName } })
			: $_('seo.user.title', { values: { user: userName } })
	);

	const description = $derived($_('seo.user.description', { values: { user: userName } }));
</script>

<Seo {title} {description} />

<TesterView {tester} heading={title} missingChannel={data.missingChannel} />
