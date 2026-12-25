import type { RequestHandler } from './$types';

import { readChannel, userPath } from '#lib/utils/links.ts';
import { redirect } from '@sveltejs/kit';

export const GET: RequestHandler = ({ params, url }) =>
	redirect(301, userPath(params.login, readChannel(url), url));
