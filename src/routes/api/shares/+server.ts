import type { RequestEvent } from './$types';

import { parseShareRequest } from '#lib/server/shares/parse.ts';
import { previewLook } from '#lib/server/preview/index.ts';
import { createShare } from '#lib/server/shares/index.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { RequestError } from '#lib/server/http.ts';
import { readBody } from '#lib/server/body.ts';
import { log } from '#lib/server/logger.ts';
import { endpoint } from '../endpoint';

const MAX_BYTES = 128 * 1024;

const tooLarge = (): RequestError => new RequestError(413, 'error.share_too_large');

async function readJson(request: Request): Promise<unknown> {
	const body = await readBody(request, MAX_BYTES, tooLarge);

	try {
		return JSON.parse(body.toString('utf8'));
	} catch {
		throw new RequestError(400, 'error.share_invalid');
	}
}

export const POST = endpoint(
	async (event: RequestEvent) => {
		await limitVisitor(event, 'shares');

		const look = await createShare(parseShareRequest(await readJson(event.request)));
		const { id } = look;

		previewLook(look, { maxAge: 0, format: 'moving' }).catch((err) =>
			log.warn('Preview', `Could not prepare the image of ${id}`, err)
		);

		return { id, url: `${event.locals.origin}/s/${id}` };
	},
	{ status: 201 }
);
