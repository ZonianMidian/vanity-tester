import type { RequestEvent } from './$types';

import { convertUpload } from '#lib/server/convert.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { RequestError } from '#lib/server/http.ts';
import { uploadKinds } from '#lib/custom.ts';
import { endpoint } from '../endpoint';

export const POST = endpoint(async (event: RequestEvent) => {
	await limitVisitor(event, 'uploads');

	const kind = uploadKinds.find((name) => name === event.url.searchParams.get('kind'));
	if (!kind) throw new RequestError(400, 'error.upload_kind');

	const image = await convertUpload(event.request, kind);
	return new Response(new Uint8Array(image), {
		headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' }
	});
});
