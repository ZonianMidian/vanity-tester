<script lang="ts">
	import type {
		ChannelCosmetics,
		UserCosmetics,
		SharedLook,
		Catalog
	} from '#lib/types/cosmetics.ts';
	import type { PageDetails, Breadcrumb, WornItem } from '#lib/seo.ts';

	import {
		toOpenGraphLocale,
		applicationSchema,
		breadcrumbSchema,
		profileSchema,
		languageLinks,
		wearingSchema,
		websiteSchema,
		catalogSchema,
		socialImages,
		shareSchema,
		inLanguage,
		shareImage,
		apiSchema,
		SITE_NAME,
		userImage,
		toJsonLd
	} from '#lib/seo.ts';
	import { describeError } from '#lib/utils/errors.ts';
	import { LANGUAGE_PARAM } from '#lib/i18n/index.ts';
	import { isDarkMode } from '#lib/tools/theme.ts';
	import { userPath } from '#lib/utils/links.ts';
	import { clip } from '#lib/summary.ts';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { _ } from 'svelte-i18n';

	interface LookData {
		catalog?: Catalog;
		user?: UserCosmetics | null;
		channel?: ChannelCosmetics | null;
		shared?: SharedLook | null;
		movingPreview?: boolean;
		worn?: { badges: WornItem[]; paint: string | null };
	}

	let {
		title = null,
		description = null,
		previewDescription = null,
		noindex = false,
		address = null,
		themeColor = null
	}: {
		title?: string | null;
		description?: string | null;
		/** For link previews, may have several lines */
		previewDescription?: string | null;
		noindex?: boolean;
		address?: string | null;
		themeColor?: string | null;
	} = $props();

	/** Characters. Search engines show less, but they read it all */
	const SEARCH_TEXT = 320;

	const origin = $derived(page.data.origin);
	const locale = $derived(page.data.locale);
	const alternates = $derived(page.data.locales.filter(({ code }) => code !== locale));
	const data = $derived((page.error ? {} : page.data) as LookData);

	const shared = $derived(data.shared ?? null);
	const user = $derived((!shared && data.user?.user) || null);
	const channel = $derived(data.channel?.channel.login ?? null);

	/** Link previews show the name of the site on their own */
	const name = $derived(title ?? SITE_NAME);
	const fullTitle = $derived(name === SITE_NAME ? name : `${name} | ${SITE_NAME}`);
	const summary = $derived.by(() => {
		if (description) return clip(description, SEARCH_TEXT).replace(/[\s,;:.]+\S*…$/, '…');
		if (page.error) return describeError(page.error, $_, page.status);
		if (page.url.pathname === '/api') {
			return $_('seo.api.description');
		}
		return $_('seo.description');
	});

	const previewText = $derived(previewDescription || summary);

	/** A user looks almost the same in every chat, so all of them count as one page */
	const path = $derived(user ? userPath(user.login) : page.url.pathname);
	const sharedPath = $derived(user ? userPath(user.login, channel) : path);

	function imageOf(type: 'png' | 'gif'): string {
		if (shared) return origin + shareImage(shared.id, type);
		return origin + (user ? userImage(user.login, channel, type) : `/og/default.${type}`);
	}

	const accepts = $derived(page.data.linkPreview);
	const moves = $derived(user || shared ? data.movingPreview : true);
	const previews = $derived(socialImages(imageOf('png'), moves ? imageOf('gif') : null, accepts));

	/** Discord sends no language when it opens the layout, but the link may have one */
	const embed = $derived.by(() => {
		if (address || (!user && !shared)) return null;

		const target = new URL(
			shared ? `/og/embed/s/${shared.id}.json` : `/og/embed/u/${user!.login}.json`,
			origin
		);
		if (user && channel) target.searchParams.set('c', channel);
		target.searchParams.set(LANGUAGE_PARAM, locale);
		return target.href;
	});
	const hidden = $derived(noindex || !!page.error);

	const localized = (path: string): string => inLanguage(origin + path, page.data.forcedLocale);

	const details = $derived<PageDetails>({
		origin,
		url: localized(path),
		locale,
		title: fullTitle,
		description: summary,
		image: imageOf('png'),
		imageAlt: (user || shared) && title ? title : SITE_NAME
	});

	const breadcrumbs = $derived.by(() => {
		const crumbs: Breadcrumb[] = [{ name: SITE_NAME, url: localized('/') }];
		const owner = shared ? shared.user : user;

		if (owner) crumbs.push({ name: owner.name, url: localized(userPath(owner.login)) });
		if (!owner || shared) crumbs.push({ name, url: details.url });
		else if (data.channel) {
			crumbs.push({ name: data.channel.channel.name, url: localized(sharedPath) });
		}

		return crumbs;
	});

	const structuredData = $derived.by(() => {
		const website = websiteSchema(origin, $_('seo.description'), locale);

		if (path === '/' && data.catalog) {
			return [website, applicationSchema(details), catalogSchema(details, data.catalog)];
		}

		return [website, pageSchema(), breadcrumbSchema(details, breadcrumbs)];
	});

	function pageSchema() {
		if (shared) return shareSchema(details, shared.createdAt);
		if (!user) return apiSchema(details);

		const title = $_('seo.user.wearing', { values: { user: user.name } });
		const { badges = [], paint = null } = data.worn ?? {};
		const items = [...badges, ...(paint ? [{ name: paint }] : [])];
		const wearing = items.length ? wearingSchema(origin, title, items) : undefined;
		return profileSchema(details, user, wearing);
	}

	const themeColors = { dark: '#211b30', light: '#f5f3f9' };
	let theme = $state<'dark' | 'light' | null>(null);
	const activeTheme = $derived(theme ?? page.data.theme);
	const barColor = $derived(themeColor ?? (activeTheme && themeColors[activeTheme]));

	onMount(() => isDarkMode.subscribe((dark) => (theme = dark ? 'dark' : 'light')));
</script>

<svelte:head>
	<title>{fullTitle}</title>
	<meta name="description" content={summary} />

	{#if hidden || shared}
		<meta name="robots" content="noindex, follow" />
	{:else}
		<meta
			name="robots"
			content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
		/>
	{/if}
	{#if !hidden}
		<link rel="canonical" href={details.url} />
		<link rel="sitemap" type="application/xml" href="/sitemap.xml" />
		{#if !shared}
			{#each languageLinks(origin + path) as language (language.code)}
				<link rel="alternate" hreflang={language.code} href={language.url} />
			{/each}
		{/if}
	{/if}

	{#if barColor}
		<meta name="theme-color" content={barColor} />
	{:else}
		<meta name="theme-color" media="(prefers-color-scheme: dark)" content={themeColors.dark} />
		<meta
			name="theme-color"
			media="(prefers-color-scheme: light)"
			content={themeColors.light}
		/>
	{/if}

	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:type" content={user ? 'profile' : 'website'} />
	<meta property="og:locale" content={toOpenGraphLocale(locale)} />
	{#each alternates as { code } (code)}
		<meta property="og:locale:alternate" content={toOpenGraphLocale(code)} />
	{/each}
	{#if user}
		<meta property="profile:username" content={user.login} />
	{/if}
	<meta property="og:title" content={name} />
	<meta property="og:description" content={previewText} />
	<!-- Some sites read this page again to make the preview -->
	<meta property="og:url" content={address ? origin + address : localized(sharedPath)} />
	{#each previews as preview (preview.url)}
		<meta property="og:image" content={preview.url} />
		{#if preview.type}
			<meta property="og:image:type" content={preview.type} />
		{/if}
		<meta property="og:image:width" content={String(preview.width)} />
		<meta property="og:image:height" content={String(preview.height)} />
		<meta property="og:image:alt" content={details.imageAlt} />
	{/each}

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={name} />
	<meta name="twitter:description" content={previewText} />
	{#if accepts !== 'moving'}
		<meta name="twitter:image" content={details.image} />
		<meta name="twitter:image:alt" content={details.imageAlt} />
	{/if}

	{#if embed}
		<link rel="discord:component-embed" type="application/json" href={embed} />
	{/if}

	{#if !hidden}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html toJsonLd(structuredData)}
	{/if}
</svelte:head>
