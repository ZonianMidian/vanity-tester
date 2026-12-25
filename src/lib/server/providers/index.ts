import type { ProviderDefinition } from './types';

import { config } from '#lib/server/config.ts';
import { byOrder } from '#lib/utils/order.ts';

const modules = import.meta.glob<ProviderDefinition>('./*/index.ts', {
	eager: true,
	import: 'default'
});

export const providers: ProviderDefinition[] = Object.values(modules)
	.filter((provider) => !config.providers.disabled.includes(provider.id))
	.sort(byOrder);

export const getProvider = (id: string): ProviderDefinition | null =>
	providers.find((provider) => provider.id === id) ?? null;
