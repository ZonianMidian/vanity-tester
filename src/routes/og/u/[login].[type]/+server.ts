import type { RequestHandler } from './$types';

import { previewLook } from '#lib/server/preview/index.ts';
import { getWorn } from '#lib/server/preview/worn.ts';
import { toHttpError } from '#lib/server/load.ts';
import { getLook } from '#lib/server/look.ts';
import { error } from '@sveltejs/kit';

const TEN_MINUTES = 10 * 60;

export const GET: RequestHandler = async ({ params, url }) => {
	const { login, type } = params;
	if (type !== 'png' && type !== 'gif') error(404);

	try {
		const look = await getLook(login, url.searchParams.get('c')?.trim() || null);
		return await previewLook(await getWorn(look), {
			maxAge: TEN_MINUTES,
			animated: type === 'gif'
		});
	} catch (err) {
		toHttpError(err);
	}
};
