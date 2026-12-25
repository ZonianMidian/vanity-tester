import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

interface ChatterinoBadge {
	tooltip: string;
	image3: string;
	users: string[];
}

const NAME = 'Chatterino';

export default defineProvider({
	id: 'chatterino',
	name: NAME,
	website: 'https://chatterino.com',
	detectMotion: ['badge'],
	logo: '/logos/chatterino.svg',
	order: 7,

	async catalog() {
		const data = await requestJson<{ badges: ChatterinoBadge[] }>(
			NAME,
			'https://api.chatterino.com/badges'
		);

		if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);

		return {
			badges: data.badges
				.filter(({ image3 }) => image3?.startsWith('https://'))
				.map(({ tooltip, image3, users }) => ({
					id: tooltip,
					title: tooltip,
					image: image3,
					users
				}))
		};
	}
});
