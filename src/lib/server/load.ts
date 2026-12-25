import { isHttpError, isRedirect, error } from '@sveltejs/kit';
import { ProviderError, RequestError } from './http';
import { log } from './logger';

export function toHttpError(err: unknown): never {
	if (isHttpError(err) || isRedirect(err)) throw err;

	if (err instanceof RequestError) {
		error(err.status, err.key, { key: err.key });
	}

	if (err instanceof ProviderError) {
		log.warn('Server', 'Upstream failure shown to the visitor', err);
		error(503, err.message, { source: err.source });
	}

	log.error('Server', 'Unexpected error while loading data', err);
	error(500, 'Internal Error');
}
