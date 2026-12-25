import type { PageServerLoad } from './$types';

import { getWorn, canMove } from '#lib/server/preview/worn.ts';
import { getLook } from '#lib/server/look.ts';
import { log } from '#lib/server/logger.ts';
import { redirect } from '@sveltejs/kit';

const COOKIE = 'userName';

export const load: PageServerLoad = async ({ url, cookies }) => {
	const name = url.searchParams.get('u')?.trim();
	const channel = url.searchParams.get('c')?.trim() || null;

	if (!name) {
		const last = cookies.get(COOKIE);
		if (last) redirect(307, `/old?u=${encodeURIComponent(last)}`);

		return { name: '', user: null, channel: null };
	}

	const look = await getLook(name, channel).catch((err) => {
		log.debug('Old', `Could not load "${name}"`, err);
		return { user: null, channel: null };
	});

	if (look.user) cookies.set(COOKIE, look.user.user.login, { path: '/old' });

	const movingPreview = !!look.user && canMove(await getWorn(look));
	return { name, ...look, movingPreview };
};
