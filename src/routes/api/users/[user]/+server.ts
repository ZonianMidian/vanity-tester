import type { RequestEvent } from './$types';

import { indexCosmetics } from '#lib/server/shares/resolve.ts';
import { requestedLocale, endpoint } from '../../endpoint';
import { providers } from '#lib/server/providers/index.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { getLook } from '#lib/server/look.ts';

const FRESH_AGE = 30;

const isFresh = ({ url }: RequestEvent): boolean =>
	['1', 'true'].includes(url.searchParams.get('fresh') ?? '');

export const GET = endpoint(
	async (event: RequestEvent) => {
		const { params, url } = event;
		const channelName = url.searchParams.get('channel')?.trim() || null;

		const fresh = isFresh(event);
		if (fresh) await limitVisitor(event, 'fresh');

		const locale = requestedLocale(event);
		const options = {
			locale,
			requireChannel: true,
			...(fresh && { maxAge: FRESH_AGE })
		};

		const look = await getLook(params.user, channelName, options);
		const { user, owned, active, failed } = look.user!;
		const index = await indexCosmetics(look, locale);

		const worn = new Set(active);
		const group = <T extends { provider: string }>(items: Map<string, T>) => {
			const groups = new Map<string, (T & { active: boolean })[]>();
			for (const ref of owned) {
				const item = items.get(ref);
				if (!item) continue;
				const list = groups.get(item.provider) ?? [];
				list.push({ ...item, active: worn.has(ref) });
				groups.set(item.provider, list);
			}
			return groups;
		};
		const badges = group(index.badges);
		const paints = group(index.paints);

		return {
			user,
			channel: look.channel,
			providers: providers
				.map((provider) => ({
					id: provider.id,
					name: provider.name,
					badges: badges.get(provider.id) ?? [],
					paints: paints.get(provider.id) ?? []
				}))
				.filter(({ badges, paints }) => badges.length || paints.length),
			failed
		};
	},
	{ maxAge: (event) => (isFresh(event) ? 0 : 60) }
);
