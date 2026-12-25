import { ProviderError, requestJson } from '#lib/server/http.ts';
import { findUsers } from '#lib/server/users.ts';
import { defineProvider } from '../types';

const NAME = 'Chatty';

interface ChattyBadge {
	id: string;
	version: string;
	meta_title: string;
	image_url_4: string;
	usernames: string[];
}

export default defineProvider({
	id: 'chatty',
	name: NAME,
	website: 'https://chatty.github.io',
	detectMotion: ['badge'],
	logo: '/logos/chatty.svg',
	order: 8,
	async catalog() {
		const data = await requestJson<ChattyBadge[]>(NAME, 'https://tduva.com/res/badges');
		if (!Array.isArray(data)) throw new ProviderError(NAME, 502);

		const chatty = data.filter(({ id }) => id === 'chatty');
		const owners = await findUsers(chatty.flatMap(({ usernames }) => usernames ?? []));

		return {
			badges: chatty
				.map(({ version, meta_title, image_url_4, usernames }) => ({
					id: version,
					title: meta_title,
					image: image_url_4.replace(/^\/\//, 'https://'),
					users: usernames?.flatMap((login) => owners.get(login.toLowerCase())?.id ?? [])
				}))
				.filter(({ image }) => image.startsWith('https://'))
		};
	}
});
