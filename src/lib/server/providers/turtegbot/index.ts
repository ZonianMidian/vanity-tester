import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'TurtegBot';

interface TurtegBadge {
	id: string;
	title: string;
	image: string;
	users: string[];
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
	}
});
