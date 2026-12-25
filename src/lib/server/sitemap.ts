/** Each one links its other languages */
export const PAGES = ['/', '/api'];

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

export function renderSitemap(origin: string): string {
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
		...PAGES.flatMap((path) => [
			'\t<url>',
			`\t\t<loc>${origin}${path}</loc>`,
			...(lastmod ? [`\t\t<lastmod>${lastmod}</lastmod>`] : []),
			'\t</url>'
		]),
		'</urlset>',
		''
	].join('\n');
}
