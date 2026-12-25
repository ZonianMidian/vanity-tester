import type { RequestHandler } from './$types';

import { previewLook, cardFormat } from '#lib/server/preview/index.ts';
import { getShare } from '#lib/server/shares/index.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { toHttpError } from '#lib/server/load.ts';
import { error } from '@sveltejs/kit';

const DAY = 24 * 60 * 60;

export const GET: RequestHandler = async (event) => {
	const { params, url } = event;
	const format = cardFormat(params.type, url.searchParams) ?? error(404);

	try {
		await limitVisitor(event, 'previews');
		return await previewLook(await getShare(params.id), { maxAge: DAY, format });
	} catch (err) {
		toHttpError(err);
	}
};
