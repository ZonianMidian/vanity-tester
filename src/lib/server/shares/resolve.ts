import type { CosmeticRef, Badge, Paint } from '#lib/types/cosmetics.ts';
import type { LookOptions } from '#lib/server/cosmetics.ts';
import type { Look } from '#lib/server/look.ts';

import { getCatalog } from '#lib/server/cosmetics.ts';
import { getLook } from '#lib/server/look.ts';

interface CosmeticIndex {
	badges: Map<CosmeticRef, Badge>;
	paints: Map<CosmeticRef, Paint>;
}

/** User badges take precedence over channel and catalog entries with the same reference */
export async function indexCosmetics(
	{ user, channel }: Look,
	locale?: string
): Promise<CosmeticIndex> {
	const { providers } = await getCatalog(locale);

	const badges = new Map<CosmeticRef, Badge>();
	const paints = new Map<CosmeticRef, Paint>();
	for (const provider of providers) {
		for (const badge of provider.badges) badges.set(badge.ref, badge);
		for (const paint of provider.paints) paints.set(paint.ref, paint);
	}
	for (const badge of channel?.badges ?? []) badges.set(badge.ref, badge);
	for (const badge of user?.badges ?? []) badges.set(badge.ref, badge);
	for (const paint of user?.paints ?? []) paints.set(paint.ref, paint);
	return { badges, paints };
}

export const getOptionalLook = (
	user: string | null,
	channel: string | null,
	options?: LookOptions
): Promise<Look> => getLook(user, channel, options).catch(() => getLook(null, channel, options));
