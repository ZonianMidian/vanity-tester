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

	const { worn, owned } = $derived(data);
	/** Anyone on Twitch has a page here, and most would be empty */
	const empty = $derived(!owned.badges && !owned.paints && !data.user?.failed.length);
	const wornNames = $derived([
		...(worn.paint ? [worn.paint] : []),
		...worn.badges.map(({ name }) => name)
	]);

	const description = $derived.by(() => {
		if (!owned.badges && !owned.paints) {
			return $_('seo.user.description', { values: { user: userName } });
		}

		const summary = $_('seo.user.summary', {
			values: {
				user: userName,
				badges: $_('section.count_badges', { values: { count: owned.badges } }),
				paints: $_('section.count_paints', { values: { count: owned.paints } })
			}
		});
		if (!wornNames.length) return summary;

		const names = new Intl.ListFormat(data.locale).format(new Set(wornNames));
		return `${summary} ${$_('seo.user.worn', { values: { names } })}`;
	});

	const previewDescription = $derived(
		wornLines(
			worn.badges.map(({ name }) => name),
			worn.paint
		).join('\n')
	);
</script>

<Seo {title} {description} {previewDescription} noindex={empty} />

<TesterView {tester} heading={title} missingChannel={data.missingChannel} />
