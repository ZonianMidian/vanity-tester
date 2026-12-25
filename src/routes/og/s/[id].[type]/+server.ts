import type { RequestHandler } from './$types';

import { previewLook } from '#lib/server/preview/index.ts';
import { getShare } from '#lib/server/shares/index.ts';
import { toHttpError } from '#lib/server/load.ts';
import { error } from '@sveltejs/kit';

const DAY = 24 * 60 * 60;

export const GET: RequestHandler = async ({ params }) => {
	const { id, type } = params;
	if (type !== 'png' && type !== 'gif') error(404);

	try {
		return await previewLook(await getShare(id), { maxAge: DAY, animated: type === 'gif' });
	} catch (err) {
		toHttpError(err);
	}
};
