import type { RequestError } from './http';

/** Reads a request without storing more than `maxBytes`, whatever its headers say */
export async function readBody(
	request: Request,
	maxBytes: number,
	tooLarge: () => RequestError
): Promise<Buffer<ArrayBuffer>> {
	if (Number(request.headers.get('content-length')) > maxBytes) throw tooLarge();

	const chunks: Uint8Array[] = [];
	let size = 0;

	for await (const chunk of request.body?.values({ preventCancel: true }) ?? []) {
		size += chunk.length;
		if (size > maxBytes) throw tooLarge();
		chunks.push(chunk);
	}

	return Buffer.concat(chunks);
}
