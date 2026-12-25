import type { UserIdentity, Catalog } from '#lib/types/cosmetics.ts';

import { supportedLocales, LANGUAGE_PARAM, defaultLocale } from '#lib/i18n/index.ts';

export const SITE_NAME = 'Vanity Tester';
export const PREVIEW = { width: 1200, height: 630, encodingFormat: 'image/png' };
export const MOVING_PREVIEW = { width: 800, height: 420 };
/**
 * For Chatterino, which drops images over 20 MB once decoded, all frames included. Its API forwards
 * files up to 300 px per side as they are, and only shrinks bigger ones to 300 px of height
 */
export const SMALL_PREVIEW = { width: 300, height: 158 };
export const SMALL_PARAM = 'small';

/** Cards accepted by the site that shows a link */
export type LinkPreview = 'moving' | 'small' | 'still';

type ImageType = 'png' | 'gif';

export const shareImage = (id: string, type: ImageType): string => `/og/s/${id}.${type}`;

export const userImage = (
	login: string,
	channel: string | null | undefined,
	type: ImageType
): string =>
	`/og/u/${encodeURIComponent(login)}.${type}${channel ? `?c=${encodeURIComponent(channel)}` : ''}`;

export interface SocialImage {
	url: string;
	type?: string;
	width: number;
	height: number;
}

/**
 * Images for a site that shows a link. Discord makes a gallery with every image it finds, other
 * sites take the first one they accept
 */
export function socialImages(
	still: string,
	moving: string | null,
	accepts: LinkPreview | null
): SocialImage[] {
	const { encodingFormat, ...size } = PREVIEW;
	const card = { url: still, type: encodingFormat, ...size };
	if (!moving || accepts === 'still') return [card];

	if (accepts === 'small') {
		const url = `${moving}${moving.includes('?') ? '&' : '?'}${SMALL_PARAM}`;
		return [{ url, ...SMALL_PREVIEW }];
	}

	// Without a type, because it may answer with a PNG
	const animated = { url: moving, ...MOVING_PREVIEW };
	return accepts === 'moving' ? [animated] : [animated, card];
}

type Schema = Record<string, unknown>;

export interface PageDetails {
	origin: string;
	url: string;
	locale: string;
	title: string;
	description: string;
	image: string;
	imageAlt: string;
}

export interface Breadcrumb {
	name: string;
	url: string;
}

export interface WornItem {
	name: string;
	image?: string;
}

const CONTEXT = 'https://schema.org';
const REPOSITORY = 'https://github.com/ZonianMidian/vanity-tester';
const publisher = {
	'@type': 'Person',
	'@id': 'https://github.com/ZonianMidian',
	name: 'ZonianMidian',
	url: 'https://github.com/ZonianMidian'
};

export function toJsonLd(schemas: Schema[]): string {
	const json = JSON.stringify(schemas).replace(/</g, '\\u003c');

	return `<script type="application/ld+json">${json}</script>`;
}

export function toOpenGraphLocale(locale: string): string {
	const { language, region } = new Intl.Locale(locale).maximize();
	return `${language}_${region}`;
}

/** Search engines see the default language when there is no parameter */
export function inLanguage(url: string, locale: string | null | undefined): string {
	if (!locale || locale === defaultLocale) return url;

	const target = new URL(url);
	target.searchParams.set(LANGUAGE_PARAM, locale);
	return target.href;
}

export const languageLinks = (url: string): { code: string; url: string }[] => [
	...supportedLocales.map((code) => ({ code, url: inLanguage(url, code) })),
	{ code: 'x-default', url }
];

const absolute = (origin: string, url: string): string => new URL(url, origin).href;

export function websiteSchema(origin: string, description: string, locale: string): Schema {
	return {
		'@context': CONTEXT,
		'@type': 'WebSite',
		'@id': `${origin}/#website`,
		name: SITE_NAME,
		alternateName: 'Vanity',
		url: `${origin}/`,
		publisher,
		description,
		inLanguage: locale,
		potentialAction: {
			'@type': 'SearchAction',
			target: {
				'@type': 'EntryPoint',
				urlTemplate: `${origin}/user/{search_term_string}`
			},
			'query-input': 'required name=search_term_string'
		}
	};
}

export function applicationSchema({ origin, description, image }: PageDetails): Schema {
	return {
		'@context': CONTEXT,
		'@type': 'WebApplication',
		'@id': `${origin}/#app`,
		name: SITE_NAME,
		url: `${origin}/`,
		description,
		inLanguage: supportedLocales,
		softwareVersion: __VERSION__,
		sameAs: REPOSITORY,
		publisher,
		image: { '@id': image },
		applicationCategory: 'EntertainmentApplication',
		operatingSystem: 'Web',
		browserRequirements: 'Requires JavaScript',
		isAccessibleForFree: true,
		offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' }
	};
}

function pageSchema(type: string, page: PageDetails, extra?: Schema): Schema {
	return {
		'@context': CONTEXT,
		'@type': type,
		'@id': page.url,
		url: page.url,
		name: page.title,
		description: page.description,
		inLanguage: page.locale,
		isPartOf: { '@id': `${page.origin}/#website` },
		primaryImageOfPage: {
			'@type': 'ImageObject',
			'@id': page.image,
			contentUrl: page.image,
			caption: page.imageAlt,
			...PREVIEW
		},
		...extra
	};
}

/** Leaves out the breadcrumbs of the home page, which would only have itself */
const withBreadcrumbs = ({ url }: PageDetails): Schema => ({
	breadcrumb: { '@id': `${url}#breadcrumb` }
});

export const shareSchema = (page: PageDetails, dateCreated: string): Schema =>
	pageSchema('WebPage', page, { ...withBreadcrumbs(page), dateCreated });

export function apiSchema(page: PageDetails): Schema {
	return pageSchema('WebPage', page, {
		...withBreadcrumbs(page),
		mainEntity: {
			'@type': 'WebAPI',
			name: `${SITE_NAME} API`,
			description: page.description,
			url: page.url,
			documentation: `${page.origin}/api/openapi.yml`,
			provider: publisher
		}
	});
}

export function profileSchema(page: PageDetails, user: UserIdentity, wearing?: Schema): Schema {
	return pageSchema('ProfilePage', page, {
		...withBreadcrumbs(page),
		mainEntity: {
			'@type': 'Person',
			name: user.name,
			alternateName: user.login,
			identifier: user.id,
			...(user.avatar && { image: user.avatar }),
			sameAs: `https://twitch.tv/${user.login}`
		},
		...(wearing && { hasPart: wearing })
	});
}

export function wearingSchema(origin: string, name: string, items: WornItem[]): Schema {
	return {
		'@type': 'ItemList',
		name,
		numberOfItems: items.length,
		itemListElement: items.map((item, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name: item.name,
			...(item.image && { image: absolute(origin, item.image) })
		}))
	};
}

export function catalogSchema(page: PageDetails, { providers }: Catalog): Schema {
	return pageSchema('CollectionPage', page, {
		mainEntity: {
			'@type': 'ItemList',
			numberOfItems: providers.length,
			itemListElement: providers.map((provider, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				name: provider.name,
				url: provider.website,
				...(provider.logo && { image: absolute(page.origin, provider.logo) })
			}))
		}
	});
}

export function breadcrumbSchema({ url }: PageDetails, crumbs: Breadcrumb[]): Schema {
	return {
		'@context': CONTEXT,
		'@type': 'BreadcrumbList',
		'@id': `${url}#breadcrumb`,
		name: crumbs.map(({ name }) => name).join(' › '),
		itemListElement: crumbs.map((crumb, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name: crumb.name,
			item: crumb.url
		}))
	};
}
