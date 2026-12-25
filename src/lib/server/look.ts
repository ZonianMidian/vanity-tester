import type { ChannelCosmetics, UserCosmetics } from '#lib/types/cosmetics.ts';
import type { LookOptions } from './cosmetics';

import { getChannelCosmetics, getUserCosmetics } from './cosmetics';
import { resolveUser } from './users';

export interface Look {
	user: UserCosmetics | null;
	channel: ChannelCosmetics | null;
}

export async function getLook(
	userName: string | null,
	channelName: string | null,
	options: LookOptions & { requireChannel?: boolean } = {}
): Promise<Look> {
	const channelTask = channelName ? resolveUser(channelName, options) : null;
	const [user, channel] = await Promise.all([
		userName ? resolveUser(userName, options) : null,
		options.requireChannel ? channelTask : (channelTask?.catch(() => null) ?? null)
	]);

	const [userCosmetics, channelCosmetics] = await Promise.all([
		user ? getUserCosmetics(user, channel, options) : null,
		channel ? getChannelCosmetics(channel, options) : null
	]);

	return { user: userCosmetics, channel: channelCosmetics };
}
