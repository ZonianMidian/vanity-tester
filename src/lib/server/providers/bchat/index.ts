import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'bChat';
const HOST = 'https://www.itsbr0dyy.dev/';

interface Group {
	users: string[];
	title: string;
	images: Record<string, string>;
}

export default defineProvider({
	id: 'bchat',
	name: NAME,
	website: 'https://bchat.itsbr0dyy.dev',
	detectMotion: ['badge'],
	logo: '/logos/bchat.webp',
	async catalog() {
		const data = await requestJson<{ badges: Record<string, Group> }>(
			NAME,
			`${HOST}api/badges`
		);
		if (!data?.badges) throw new ProviderError(NAME, 502);

		return {
			badges: Object.entries(data.badges)
				.map(([id, { users, title, images }]) => ({
					id,
					title,
					image: images?.['4x'],
					users
				}))
				.filter(({ image }) => image?.startsWith('https://'))
		};
	}
});
