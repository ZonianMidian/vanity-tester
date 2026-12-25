import type { Badge } from '#lib/types/cosmetics.ts';
import type { Look } from '#lib/server/look.ts';
import type { PreviewLook } from './index';

import { applyOverride, DEFAULT_COLOR, findOverride, slotKey } from '#lib/cosmetics.ts';
import { indexCosmetics } from '#lib/server/shares/resolve.ts';
import { providers } from '#lib/server/providers/index.ts';
import { getProviderInfo } from '#lib/server/cosmetics.ts';

/** Images still being read count as moving, since the GIF address also answers with a PNG */
export const canMove = ({ badges, paint }: Pick<PreviewLook, 'badges' | 'paint'>): boolean =>
	[...badges, ...(paint ? [paint] : [])].some(({ animated }) => animated !== false);

export async function getWorn(look: Look, locale?: string): Promise<PreviewLook> {
	const { user, active } = look.user!;
	const index = await indexCosmetics(look, locale);

	const worn = new Map<string, Badge>();
	for (const ref of active) {
		const badge = index.badges.get(ref);
		if (badge) worn.set(slotKey(badge), badge);
	}

	const slots = providers.flatMap((provider) =>
		getProviderInfo(provider).slots.map((slot) => slotKey({ provider: provider.id, slot }))
	);

	return {
		name: user.name,
		color: user.color ?? DEFAULT_COLOR,
		badges: slots
			.flatMap((slot) => worn.get(slot) ?? [])
			.map((badge) => applyOverride(badge, findOverride(badge, look.channel))),
		paint: active.map((ref) => index.paints.get(ref)).find((paint) => !!paint) ?? null
	};
}
