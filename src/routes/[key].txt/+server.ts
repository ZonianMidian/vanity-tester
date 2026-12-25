import type { RequestHandler } from './$types';

import { indexNowKey } from '#lib/server/indexnow.ts';
import { error } from '@sveltejs/kit';

/** Proves to IndexNow that the submissions come from this site */
export const GET: RequestHandler = ({ params }) => {
	const key = indexNowKey();
	if (!key || params.key !== key) error(404, 'Not Found');

	return new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
