import { languageLinks } from '#lib/seo.ts';

const PAGES = ['/', '/api'];

const pageLinks = (origin: string) => PAGES.map((path) => languageLinks(origin + path));

/** Both the catalog footer and the OpenAPI document publish the calendar version */
function releaseDate(version: string): string | null {
	if (!/^\d{4}\.\d{1,2}\.\d{1,2}$/.test(version)) return null;
	const date = version
		.split('.')
		.map((part) => part.padStart(2, '0'))
		.join('-');
	const timestamp = Date.parse(date);
	return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(date)
		? date
		: null;
}

const lastmod = releaseDate(__VERSION__);

const escape = (text: string): string => text.replaceAll('&', '&amp;');

/** Addresses of the sitemap, one per language of each page */
export const sitemapUrls = (origin: string): string[] => [
	...new Set(pageLinks(origin).flatMap((languages) => languages.map(({ url }) => url)))
];

export function renderSitemap(origin: string): string {
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
		...pageLinks(origin).flatMap((languages) => {
			const alternates = languages.map(
				(language) =>
					`\t\t<xhtml:link rel="alternate" hreflang="${language.code}" href="${escape(language.url)}"/>`
			);
			const addresses = [...new Set(languages.map((language) => language.url))];

			return addresses.flatMap((address) => [
				'\t<url>',
				`\t\t<loc>${escape(address)}</loc>`,
				...(lastmod ? [`\t\t<lastmod>${lastmod}</lastmod>`] : []),
				...alternates,
				'\t</url>'
			]);
		}),
		'</urlset>',
		''
	].join('\n');
}
