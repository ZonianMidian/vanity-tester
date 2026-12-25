import type { ProviderDefinition } from '#lib/server/providers/types.ts';

import { getProviderCatalog, getProviderInfo } from '#lib/server/cosmetics.ts';
import { providers } from '#lib/server/providers/index.ts';
import { endpoint } from '../endpoint';

async function summarize(provider: ProviderDefinition) {
	const catalog = await getProviderCatalog(provider);

	return {
		...getProviderInfo(provider),
		logo: catalog?.logo ?? provider.logo ?? null,
		available: catalog !== null,
		badges: catalog?.badges.length ?? 0,
		paints: catalog?.paints.length ?? 0
	};
}

export const GET = endpoint(
	async () => ({ providers: await Promise.all(providers.map(summarize)) }),
	{ maxAge: 60 }
);
