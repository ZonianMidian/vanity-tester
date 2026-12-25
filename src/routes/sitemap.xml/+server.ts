import type { RequestHandler } from './$types';

import { renderSitemap } from '#lib/server/sitemap.ts';

export const GET: RequestHandler = ({ locals }) =>
	new Response(renderSitemap(locals.origin), {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=86400'
		}
	});
