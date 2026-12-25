import type { RequestHandler } from './$types';

import { previewLook, cardFormat } from '#lib/server/preview/index.ts';
import { getWorn } from '#lib/server/preview/worn.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { toHttpError } from '#lib/server/load.ts';
import { getLook } from '#lib/server/look.ts';
import { error } from '@sveltejs/kit';

const TEN_MINUTES = 10 * 60;

export const GET: RequestHandler = async (event) => {
	const { params, url } = event;
	const format = cardFormat(params.type, url.searchParams) ?? error(404);

	try {
		await limitVisitor(event, 'previews');
		const look = await getLook(params.login, url.searchParams.get('c')?.trim() || null);
		return await previewLook(await getWorn(look), { maxAge: TEN_MINUTES, format });
	} catch (err) {
		toHttpError(err);
	}
};
