import type { RequestEvent } from './$types';

import { getChannelCosmetics } from '#lib/server/cosmetics.ts';
import { requestedLocale, endpoint } from '../../endpoint';
import { resolveUser } from '#lib/server/users.ts';

export const GET = endpoint(
	async (event: RequestEvent) =>
		getChannelCosmetics(await resolveUser(event.params.channel), {
			locale: requestedLocale(event)
		}),
	{ maxAge: 300 }
);
