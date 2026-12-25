import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'BadgeHQ';
const WEBSITE = 'https://www.badgehq.xyz';

const STAFF = ['developer', 'contributor'];

interface Catalog {
	badges: {
		id: string;
		tooltip: string;
		description?: string;
		listed: boolean;
		images: Record<string, string>;
	}[];
	users: Record<string, { badges: string[] }>;
}

export default defineProvider({
	id: 'badgehq',
	name: NAME,
	website: WEBSITE,
	detectMotion: ['badge'],
	logo: '/logos/badgehq.svg',
	slots: ['staff', 'base'],
	async catalog() {
		const { badges, users } = await requestJson<Catalog>(NAME, `${WEBSITE}/api/v1/badges`);
		if (!Array.isArray(badges) || !users) throw new ProviderError(NAME, 502);

		const owners = Object.entries(users);

		return {
			badges: badges
				.filter(({ listed }) => listed)
				.map(({ id, tooltip, description, images }) => ({
					id,
					title: tooltip,
					description,
					image: images['4x'] || images['3x'],
					slot: STAFF.includes(id) ? 'staff' : 'base',
					users: owners.flatMap(([user, { badges: ids }]) =>
						ids.includes(id) ? [user] : []
					)
				}))
				.filter(({ image }) => image?.startsWith('https://'))
		};
	}
});
