import type { RequestHandler } from './$types';

import { languageLinks } from '#lib/seo.ts';

const PAGES = ['/', '/api'];

// Both the catalog footer and the OpenAPI document publish the calendar version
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

export const GET: RequestHandler = ({ url }) => {
	const escape = (text: string) => text.replaceAll('&', '&amp;');
	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
		...PAGES.map((path) => languageLinks(url.origin + path)).flatMap((languages) => {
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
	];

	return new Response(xml.join('\n'), {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=86400'
		}
	});
};
