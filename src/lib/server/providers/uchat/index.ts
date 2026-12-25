import { ProviderError, requestJson } from '#lib/server/http.ts';
import { type CatalogBadge, defineProvider } from '../types';

const NAME = 'UChat';

type Images = Partial<Record<'1x' | '2x' | '3x' | '4x', string>>;

interface UChatBadge {
	id: string;
	title: string;
	imgs?: { animated?: Images; static?: Images };
	users?: string[] | Record<string, string[]>;
}

const largest = (images: Images = {}): string | undefined =>
	images['4x'] ?? images['3x'] ?? images['2x'] ?? images['1x'];

const twitchUsers = (users: UChatBadge['users']): string[] =>
	(Array.isArray(users) ? users : (users?.twitch ?? [])).filter((id) => /^\d+$/.test(id));

export default defineProvider({
	id: 'uchat',
	name: NAME,
	website: 'https://chat.unii.dev',
	logo: '/logos/uchat.svg',
	async catalog() {
		const data = await requestJson<Record<string, UChatBadge[]>>(
			NAME,
			'https://api.unii.dev/badges'
		);
		if (!data || typeof data !== 'object' || Array.isArray(data))
			throw new ProviderError(NAME, 502);

		const badges = new Map<string, CatalogBadge>();
		for (const [set, list] of Object.entries(data)) {
			if (!Array.isArray(list)) continue;
			for (const { id, title, imgs, users } of list) {
				const moving = largest(imgs?.animated);
				const image = moving ?? largest(imgs?.static);
				if (!id || !image?.startsWith('https://')) continue;
				const key = badges.has(id) ? `${set.toLowerCase()}-${id}` : id;
				badges.set(key, {
					id: key,
					title: title || id,
					image,
					users: twitchUsers(users),
					animated: !!moving
				});
			}
		}
		if (!badges.size) throw new ProviderError(NAME, 502);
		return { badges: [...badges.values()] };
	}
});
