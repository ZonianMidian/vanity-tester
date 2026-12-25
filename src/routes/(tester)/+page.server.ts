import type { PageServerLoad } from './$types';

import { readChannel, userPath } from '#lib/utils/links.ts';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = ({ url }) => {
	const user = url.searchParams.get('u')?.trim();
	if (user) redirect(301, userPath(user, readChannel(url), url));
};
