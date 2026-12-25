import type { RequestEvent } from './$types';

import { getShare } from '#lib/server/shares/index.ts';
import { endpoint } from '../../endpoint';

export const GET = endpoint(({ params }: RequestEvent) => getShare(params.id), { maxAge: 3600 });
