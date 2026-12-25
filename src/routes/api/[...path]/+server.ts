import { RequestError } from '#lib/server/http.ts';
import { endpoint } from '../endpoint';

export const fallback = endpoint(() => {
	throw new RequestError(404, 'error.endpoint_not_found');
});
