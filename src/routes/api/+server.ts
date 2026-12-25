import { endpoint } from './endpoint';

export const GET = endpoint(({ locals }) => ({
	name: 'Vanity Tester',
	version: __VERSION__,
	documentation: `${locals.origin}/api`,
	openapi: `${locals.origin}/api/openapi.yml`
}));
