import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider, type KnownUser } from '../types';

const NAME = 'Moltorino';

interface Bundle {
	badges: { id: string; tooltip: string; description: string; images: Record<string, string> }[];
	users: Record<string, { badges: string[]; activeBadge?: string | null }>;
}

export default defineProvider({
	id: 'moltorino',
	name: NAME,
	website: 'https://moltorino.com',
	detectMotion: ['badge'],
	logo: '/logos/moltorino.svg',
	async catalog() {
		const data = await requestJson<Bundle>(NAME, 'https://api.moltorino.com/v2/badges');
		if (!Array.isArray(data?.badges) || !data.users) throw new ProviderError(NAME, 502);

		const users: Record<string, KnownUser> = {};
		const owners = new Map(data.badges.map(({ id }) => [id, [] as string[]]));
		for (const [user, { badges, activeBadge }] of Object.entries(data.users)) {
			if (!badges?.length) continue;
			users[user] = { active: activeBadge ? [activeBadge] : [] };
			for (const id of badges) owners.get(id)?.push(user);
		}
		return {
			badges: data.badges
				.map(({ id, tooltip, description, images }) => ({
					id,
					title: tooltip,
					description,
					image: images?.['3x'],
					users: owners.get(id)
				}))
				.filter(({ image }) => image?.startsWith('https://')),
			users
		};
	}
});
