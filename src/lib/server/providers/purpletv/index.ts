import { ProviderError, requestJson } from '#lib/server/http.ts';
import { type CatalogBadge, defineProvider } from '../types';

const NAME = 'PurpleTV';

interface Donations {
	defaultBadgeUrl: string;
	users: { userId: string; badgeUrl: string }[];
}

export default defineProvider({
	id: 'purpletv',
	name: NAME,
	website: 'https://nopbreak.ru',
	detectMotion: ['badge'],
	logo: '/logos/purpletv.svg',
	async catalog() {
		const data = await requestJson<Donations>(NAME, 'https://api.nopbreak.ru/orange/donations');
		if (!Array.isArray(data?.users)) throw new ProviderError(NAME, 502);
		const badges = new Map<string, CatalogBadge>();
		for (const { userId, badgeUrl } of data.users) {
			const developer = String(userId) === '157861306';
			const id = developer ? 'developer' : 'donor';
			const title = developer ? 'PurpleTV Developer' : 'PurpleTV Donor Badge';
			const image = developer ? badgeUrl : data.defaultBadgeUrl;
			if (!image?.startsWith('https://')) continue;
			if (!badges.has(id)) badges.set(id, { id, title, image, users: [] });
			badges.get(id)?.users?.push(String(userId));
		}
		return { badges: [...badges.values()] };
	}
});
