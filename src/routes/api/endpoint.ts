import type { RequestEvent } from '@sveltejs/kit';

import { ProviderError, RequestError } from '#lib/server/http.ts';
import { limitVisitor, LimitError } from '#lib/server/limit.ts';
import { publicText } from '#lib/server/response.ts';
import { resolveLocale } from '#lib/i18n/index.ts';
import { log } from '#lib/server/logger.ts';

const messages: Record<string, string> = {
	'error.username': 'That is not a valid Twitch username or ID',
	'error.user_not_found': 'There is no Twitch user with that name or ID',
	'error.provider_not_found': 'There is no provider with that ID',
	'error.share_not_found': 'There is no look with that ID',
	'error.share_invalid': 'The body does not describe a look',
	'error.share_too_large': 'The body is too large',
	'error.upload_kind': 'The kind has to be "badge" or "paint"',
	'error.upload_unsupported': 'Only images and videos that can be read are accepted',
	'error.upload_too_large': 'The file is too large',
	'error.uploads_busy': 'There are too many uploads at once, try again later',
	'error.endpoint_not_found': 'There is no endpoint here, they are documented in /api',
	'status.429': 'Too many requests, try again later'
};

export const requestedLocale = ({ url }: { url: URL }): string =>
	resolveLocale(url.searchParams.get('lang'));

interface EndpointOptions<T> {
	status?: number;
	maxAge?: number | ((event: T) => number);
}

function describe(event: RequestEvent, err: unknown): { status: number; message: string } {
	if (err instanceof RequestError) {
		return { status: err.status, message: messages[err.key] ?? err.key };
	}

	if (err instanceof ProviderError) {
		return { status: 503, message: `${err.source} is not available right now` };
	}

	log.error('API', `${event.request.method} ${event.url.pathname} failed`, err);
	return { status: 500, message: 'Internal error' };
}

export function endpoint<T extends RequestEvent>(
	handler: (event: T) => unknown,
	{ status = 200, maxAge = 0 }: EndpointOptions<T> = {}
): (event: T) => Promise<Response> {
	return async (event) => {
		const headers = new Headers({ 'Cache-Control': 'no-store' });
		if (event.request.method !== 'POST') headers.set('Access-Control-Allow-Origin', '*');

		try {
			await limitVisitor(event, 'api');
			const body = await handler(event);
			if (body instanceof Response) return body;

			const seconds = typeof maxAge === 'function' ? maxAge(event) : maxAge;
			if (seconds) {
				return await publicText(
					event.request,
					JSON.stringify(body),
					'application/json',
					seconds
				);
			}

			return Response.json(body, { status, headers });
		} catch (err) {
			const error = describe(event, err);
			if (err instanceof LimitError) headers.set('Retry-After', String(err.retryAfter));

			return Response.json({ error }, { status: error.status, headers });
		}
	};
}
