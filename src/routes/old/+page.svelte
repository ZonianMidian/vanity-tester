<script lang="ts">
	import { Tester } from '#lib/tester/state.svelte.ts';
	import { noAutofill } from '#lib/utils/autofill.ts';
	import { debounce } from '#lib/utils/debounce.ts';
	import { track } from '#lib/tools/analytics.ts';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { _ } from 'svelte-i18n';

	import PaintFilters from '#lib/components/PaintFilters.svelte';
	import Visualizer from './Visualizer.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import BadgeList from './BadgeList.svelte';
	import PaintList from './PaintList.svelte';
	import Config from './Config.svelte';
	import Icon from './Icon.svelte';

	const TYPING_DELAY = 2000;

	let { data } = $props();

	let current: Tester | undefined;

	const tester = $derived.by(() => {
		const { catalog, user, channel, name } = data;
		return untrack(() => (current = createTester({ catalog, user, channel }, name)));
	});

	let channel = $derived(data.channel?.channel.name ?? '');
	let loading = $state<'user' | 'channel' | null>(null);
	let searching = $state(false);
	let menu = $state(false);
	let badges = $state(true);
	let paints = $state(true);

	const seo = $derived.by(() => {
		if (!data.user) {
			return {
				title: 'Vanity Tester',
				description: 'Try colors, paints and badges on your Twitch user',
				address: '/old'
			};
		}

		const { name, login } = data.user.user;
		const channel = data.channel?.channel;

		return {
			title: channel ? `${name} in ${channel.name}` : name,
			description: $_('seo.user.description', { values: { user: name } }),
			address: `/old?u=${login}${channel ? `&c=${channel.login}` : ''}`
		};
	});

	function createTester(look: ConstructorParameters<typeof Tester>[0], name: string): Tester {
		const next = new Tester(look, current, { hidden: current?.hidden });
		if (!look.user) next.setName(name);
		if (!current) return next;

		next.everything = current.everything;
		next.overrides = current.overrides;

		if (look.user && look.user.user.id === current.user?.user.id) {
			next.name = current.name;
			next.color = current.color;
		}
		return next;
	}

	async function load(what: 'user' | 'channel', user: string, channel: string) {
		const query = `u=${encodeURIComponent(user)}`;

		tester.query = '';
		searching = false;
		loading = what;
		track('vanity', { [what]: (what === 'user' ? user : channel).toLowerCase() });

		const options = { reset: false };
		try {
			if (channel) {
				await goto(resolve(`/old?${query}&c=${encodeURIComponent(channel)}`), options);
			} else {
				await goto(resolve(`/old?${query}`), options);
			}
		} finally {
			loading = null;
		}
	}

	const loadUser = debounce((name: string) => {
		if (name && name.toLowerCase() !== tester.user?.user.login) {
			load('user', name, channel.trim());
		}
	}, TYPING_DELAY);

	const loadChannel = debounce((name: string) => {
		if (tester.user) load('channel', tester.user.user.name, name);
	}, TYPING_DELAY);

	const trackSearch = debounce((value: string) => {
		if (value) track('search', { value });
	}, TYPING_DELAY);

	onMount(() => {
		track('load-link', {
			user: data.user?.user.login ?? '',
			channel: data.channel?.channel.login ?? ''
		});

		return () => [loadUser, loadChannel, trackSearch].forEach(({ cancel }) => cancel());
	});

	function toggleMenu() {
		menu = !menu;
		track('button-menu', { value: menu });
	}

	function handleKeydown({ key }: KeyboardEvent) {
		if (key !== 'Escape') return;

		tester.query = '';
		if (searching) searching = false;
		else toggleMenu();
	}

	function handlePointerDown({ target }: PointerEvent) {
		if (!(target as Element).closest('#search-field')) searching = false;
	}
</script>

<Seo {...seo} themeColor="#181818" noindex />

<svelte:window onkeydown={handleKeydown} onpointerdown={handlePointerDown} />

<PaintFilters {tester} />

<h1 class="sr-only">{seo.title}</h1>

<button type="button" class="gear-button" aria-label="Config" onclick={toggleMenu}>
	<Icon name="gear" />
</button>

{#if searching}
	<!-- svelte-ignore a11y_autofocus -->
	<input
		type="text"
		id="search-field"
		placeholder="Search..."
		aria-label="Search"
		{...noAutofill}
		autofocus
		bind:value={tester.query}
		oninput={() => trackSearch(tester.query.trim().toLowerCase())}
	/>
{:else if tester.user}
	<button
		type="button"
		id="search-button"
		aria-label="Search"
		data-umami-event="button-search"
		onclick={() => (searching = true)}
	>
		<Icon name="search" />
	</button>
{/if}

{#if menu}
	<Config
		{tester}
		bind:channel
		bind:badges
		bind:paints
		loading={!!loading}
		onchannel={(value, now) => {
			if (now) loadChannel.flush();
			else loadChannel(value);
		}}
		onclose={toggleMenu}
	/>
{/if}

<Visualizer
	{tester}
	disabled={loading === 'user'}
	oninput={(value) => {
		tester.setName(value);
		loadUser(tester.name);
	}}
	onenter={loadUser.flush}
/>

{#if loading}
	<div id="rotating-circle"><Icon name="spinner" class="spin-pulse" /></div>
{:else if !data.name}
	<div id="user-arrow">
		<Icon name="up" class="fade" />
		<p>Type a username</p>
	</div>
{/if}

{#if tester.user && loading !== 'user'}
	{#if badges}<BadgeList {tester} />{/if}
	{#if paints}<PaintList {tester} />{/if}
{/if}
