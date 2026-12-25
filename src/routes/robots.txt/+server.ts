import type { RequestHandler } from './$types';

/** Nothing is blocked: a crawler has to open an address to see that it asks not to be indexed */
export const GET: RequestHandler = ({ locals }) => {
	const rules = ['User-agent: *', 'Allow: /', '', `Sitemap: ${locals.origin}/sitemap.xml`, ''];

	return new Response(rules.join('\n'), {
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600'
		}
	});
};
