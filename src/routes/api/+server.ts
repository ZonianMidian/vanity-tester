import { endpoint } from './endpoint';

export const GET = endpoint(({ url }) => ({
	name: 'Vanity Tester',
	version: __VERSION__,
	documentation: `${url.origin}/api`,
	openapi: `${url.origin}/api/openapi.yml`
}));
