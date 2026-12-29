import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'TurtegBot';

interface TurtegBadge {
	id: string;
	title: string;
	image: string;
	users: string[];
}

interface TurtegUser {
	id: string;
}

export default defineProvider({
	id: 'turtegbot',
	name: NAME,
	website: 'https://turteg.xslash.ovh',
	detectMotion: ['badge'],
	logo: '/logos/turtegbot.svg',
	async catalog() {
		const data = await requestJson<{ badges: TurtegBadge[] }>(
			NAME,
			'https://turteg-api.xslash.ovh/v1/ffz/badges'
		);
		if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);

		return {
			badges: data.badges
				.filter(({ image }) => image?.startsWith('https://'))
				.map(({ id, title, image, users }) => ({
					id: id.replace('badge:', ''),
					title,
					image,
					users
				}))
		};
	},
	async user({ id }) {
		let userData: { user: TurtegUser } | null = null;
		try {
			userData = await requestJson<{ user: TurtegUser }>(
				NAME,
				`https://turteg-api.xslash.ovh/v1/users/twitch/${id}`
			);
		} catch (err) {
			if (err instanceof ProviderError && err.status === 404) return {};
			throw err;
		}
		if (!userData?.user) throw new ProviderError(NAME, 502);

		const userId = userData.user.id;
		if (userId === null) return {};
		
		const userBadgesData = await requestJson<{ badges: TurtegBadge[] }>(
			NAME,
			`https://turteg-api.xslash.ovh/v1/entitlements/${userId}/badges`
		);
		if (!Array.isArray(userBadgesData?.badges)) throw new ProviderError(NAME, 502);

		return {
			badges: userBadgesData.badges
				.filter(({ image }) => image?.startsWith('https://'))
				.map((badge) => badge.id.replace('badge:', '')),
			activeBadges: userBadgesData.badges
				.filter(({ users }) => users.includes(id))
				.map((badge) => badge.id.replace('badge:', ''))
		};
	}
});
