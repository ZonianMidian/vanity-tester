import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = '7Overlay';

interface Response {
	badges: {
		id: string;
		display_name: string;
		description: string;
		enabled: boolean;
		images: { webp: string };
		users: string[];
	}[];
	users: Record<string, string>;
}

export default defineProvider({
	id: '7overlay',
	name: NAME,
	website: 'https://7overlay.com',
	detectMotion: ['badge'],
	logo: '/logos/7overlay.svg',
	async catalog() {
		const { badges, users } = await requestJson<Response>(
			NAME,
			'https://7overlay.com/api/public/badges/all'
		);
		if (!Array.isArray(badges) || !users) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ enabled }) => enabled)
				.map(({ id, display_name, description, images, users }) => ({
					id,
					title: display_name,
					description: description || undefined,
					image: images.webp,
					users
				})),
			users: Object.fromEntries(
				Object.entries(users).map(([user, badge]) => [user, { active: [badge] }])
			)
		};
	}
});
