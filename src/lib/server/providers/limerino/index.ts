import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider, type KnownUser } from '../types';

const NAME = 'Limerino';

interface Badge {
	id: string;
	kind: string;
	data: {
		tooltip: string;
		about?: string;
		host: { url: string };
	};
}

interface Badges {
	badges: Badge[];
	users: Record<string, string[]>;
}

export default defineProvider({
	id: 'limerino',
	name: NAME,
	website: 'https://limerino.com',
	detectMotion: ['badge'],
	logo: '/logos/limerino.svg',
	async catalog() {
		const { badges, users } = await requestJson<Badges>(
			NAME,
			'https://api.limerino.com/v1/badges/all'
		);
		if (!Array.isArray(badges) || !users) throw new ProviderError(NAME, 502);

		const owners = Object.entries(users);

		return {
			badges: badges
				.filter(({ kind, data }) => kind === 'BADGE' && data?.host?.url?.startsWith('//'))
				.map(({ id, data }) => ({
					id,
					title: data.tooltip,
					description: data.about,
					image: `https:${data.host.url}/4x.webp`,
					users: owners.flatMap(([user, ids]) => (ids.includes(id) ? [user] : []))
				})),
			users: Object.fromEntries(
				owners.map(([user, ids]): [string, KnownUser] => [user, { active: [ids[0]] }])
			)
		};
	}
});
