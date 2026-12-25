import type { RequestEvent } from './$types';

import { resolveUser } from '#lib/server/users.ts';
import { endpoint } from '../../../endpoint';

export const GET = endpoint(({ params }: RequestEvent) => resolveUser(params.user), {
	maxAge: 300
});
