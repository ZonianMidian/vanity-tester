import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider, type KnownUser } from '../types';

const NAME = 'StreamNook';
const WEBSITE = 'https://streamnook.app';

interface Cosmetics {
	badges: {
		slug: string;
		name: string;
		description: string | null;
		image_url: string;
		userids: string[];
	}[];
	users: Record<string, { applied: string }>;
}

export default defineProvider({
	id: 'streamnook',
	name: NAME,
	website: WEBSITE,
	detectMotion: ['badge'],
	logo: '/logos/streamnook.svg',
	order: 11,
	async catalog() {
		const { badges, users } = await requestJson<Cosmetics>(
			NAME,
			`${WEBSITE}/api/v1/cosmetics/badges/users`
		);
		if (!Array.isArray(badges) || !users) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ image_url }) => image_url?.startsWith('https://'))
				.map(({ slug, name, description, image_url, userids }) => ({
					id: slug,
					title: name,
					description: description ?? undefined,
					image: image_url,
					users: userids
				})),
			users: Object.fromEntries(
				Object.entries(users).map(([user, { applied }]): [string, KnownUser] => [
					user,
					{ active: [applied] }
				])
			)
		};
	}
});
