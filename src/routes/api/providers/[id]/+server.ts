import type { RequestEvent } from './$types';

import { ProviderError, RequestError } from '#lib/server/http.ts';
import { getProviderCatalog } from '#lib/server/cosmetics.ts';
import { getProvider } from '#lib/server/providers/index.ts';
import { requestedLocale, endpoint } from '../../endpoint';

export const GET = endpoint(
	async (event: RequestEvent) => {
		const provider = getProvider(event.params.id);
		if (!provider) throw new RequestError(404, 'error.provider_not_found');

		const catalog = await getProviderCatalog(provider, requestedLocale(event));
		if (!catalog) throw new ProviderError(provider.name, 503);

		return catalog;
	},
	{ maxAge: 300 }
);
