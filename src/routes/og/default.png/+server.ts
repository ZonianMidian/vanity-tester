import type { RequestHandler } from './$types';

import { previewSite } from '#lib/server/preview/index.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { toHttpError } from '#lib/server/load.ts';

export const GET: RequestHandler = async (event) => {
	try {
		await limitVisitor(event, 'previews');
		return await previewSite();
	} catch (err) {
		toHttpError(err);
	}
};
