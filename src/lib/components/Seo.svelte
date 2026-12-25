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
		MOVING_PREVIEW,
		profileSchema,
		languageLinks,
		wearingSchema,
		websiteSchema,
		catalogSchema,
		shareSchema,
		inLanguage,
		apiSchema,
		SITE_NAME,
		toJsonLd,
		PREVIEW
	} from '#lib/seo.ts';
	import { describeError } from '#lib/utils/errors.ts';
	import { isDarkMode } from '#lib/tools/theme.ts';
	import { userPath } from '#lib/utils/links.ts';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { _ } from 'svelte-i18n';

	interface LookData {
		catalog?: Catalog;
		user?: UserCosmetics | null;
		channel?: ChannelCosmetics | null;
		shared?: SharedLook | null;
		movingPreview?: boolean;
		wearing?: WornItem[];
	}

	let {
		title = null,
		description = null,
		noindex = false,
		address = null,
		themeColor = null
	}: {
		title?: string | null;
		description?: string | null;
		noindex?: boolean;
		address?: string | null;
		themeColor?: string | null;
	} = $props();

	const origin = $derived(page.url.origin);
	const locale = $derived(page.data.locale);
	const alternates = $derived(page.data.locales.filter(({ code }) => code !== locale));
	const data = $derived((page.error ? {} : page.data) as LookData);

	const shared = $derived(data.shared ?? null);
	const user = $derived((!shared && data.user?.user) || null);
	const channel = $derived(data.channel?.channel.login ?? null);

	const name = $derived(title ? `${title} | ${SITE_NAME}` : SITE_NAME);
	const summary = $derived.by(() => {
		if (description) return description;
		if (page.error) return describeError(page.error, $_, page.status);
		if (page.url.pathname === '/api') {
			return $_('seo.api.description');
		}
		return $_('seo.description');
	});

	const path = $derived(user ? userPath(user.login, channel) : page.url.pathname);

	function imageOf(type: 'png' | 'gif'): string {
		if (shared) return `${origin}/og/s/${shared.id}.${type}`;
		if (!user) return `${origin}/og/default.png`;

		const query = channel ? `?c=${encodeURIComponent(channel)}` : '';
		return `${origin}/og/u/${user.login}.${type}${query}`;
	}

	const mainImage = $derived(imageOf(data.movingPreview ? 'gif' : 'png'));
	const hidden = $derived(noindex || !!page.error);

	const localized = (path: string): string => inLanguage(origin + path, page.data.forcedLocale);

	const details = $derived<PageDetails>({
		origin,
		url: localized(path),
		locale,
		title: name,
		description: summary,
		image: imageOf('png'),
		imageAlt: (user || shared) && title ? title : SITE_NAME
	});

	const breadcrumbs = $derived.by(() => {
		const crumbs: Breadcrumb[] = [{ name: SITE_NAME, url: localized('/') }];
		const owner = shared ? shared.user : user;

		if (owner) crumbs.push({ name: owner.name, url: localized(userPath(owner.login)) });
		if (!owner || shared) crumbs.push({ name: title ?? name, url: details.url });
		else if (data.channel) crumbs.push({ name: data.channel.channel.name, url: details.url });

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
		const wearing = data.wearing?.length
			? wearingSchema(origin, title, data.wearing)
			: undefined;
		return profileSchema(details, user, wearing);
	}

	const themeColors = { dark: '#211b30', light: '#f5f3f9' };
	let theme = $state<'dark' | 'light' | null>(null);
	const activeTheme = $derived(theme ?? page.data.theme);
	const barColor = $derived(themeColor ?? (activeTheme && themeColors[activeTheme]));

	onMount(() => isDarkMode.subscribe((dark) => (theme = dark ? 'dark' : 'light')));
</script>

<svelte:head>
	<title>{name}</title>
	<meta name="description" content={summary} />

	{#if hidden || shared}
		<meta name="robots" content="noindex, follow" />
	{:else}
		<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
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
	<meta property="og:description" content={summary} />
	<meta property="og:url" content={address ? origin + address : details.url} />
	{#if data.movingPreview}
		<meta property="og:image" content={mainImage} />
		<meta property="og:image:width" content={String(MOVING_PREVIEW.width)} />
		<meta property="og:image:height" content={String(MOVING_PREVIEW.height)} />
		<meta property="og:image:alt" content={details.imageAlt} />
	{/if}
	<meta property="og:image" content={details.image} />
	<meta property="og:image:type" content={PREVIEW.encodingFormat} />
	<meta property="og:image:width" content={String(PREVIEW.width)} />
	<meta property="og:image:height" content={String(PREVIEW.height)} />
	<meta property="og:image:alt" content={details.imageAlt} />

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={name} />
	<meta name="twitter:description" content={summary} />
	<meta name="twitter:image" content={mainImage} />
	<meta name="twitter:image:alt" content={details.imageAlt} />

	{#if !hidden}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html toJsonLd(structuredData)}
	{/if}
</svelte:head>
