import type { RequestHandler } from './$types';

import { previewSite, cardFormat } from '#lib/server/preview/index.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { toHttpError } from '#lib/server/load.ts';
import { error } from '@sveltejs/kit';

export const GET: RequestHandler = async (event) => {
	const { params, url } = event;
	const format = cardFormat(params.type, url.searchParams) ?? error(404);

	try {
		await limitVisitor(event, 'previews');
		return await previewSite(format);
	} catch (err) {
		toHttpError(err);
	}
};
