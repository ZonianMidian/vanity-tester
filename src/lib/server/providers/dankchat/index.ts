import { ProviderError, requestJson } from '#lib/server/http.ts';
import { type CatalogBadge, defineProvider } from '../types';

const NAME = 'DankChat';

interface DankBadge {
	type: string;
	url: string;
	users: string[];
}

export default defineProvider({
	id: 'dankchat',
	name: NAME,
	website: 'https://dank.chat',
	detectMotion: ['badge'],
	logo: '/logos/dankchat.svg',
	order: 9,
	async catalog() {
		const data = await requestJson<DankBadge[]>(NAME, 'https://flxrs.com/api/badges');
		if (!Array.isArray(data)) throw new ProviderError(NAME, 502);
		const badges = new Map<string, CatalogBadge>();
		const duplicates = new Set<string>();
		for (const { type, url, users } of data) {
			if (!url?.startsWith('https://')) continue;
			const existing = badges.get(type);
			if (existing) {
				duplicates.add(type);
				existing.users = [...new Set([...(existing.users ?? []), ...(users ?? [])])];
			} else {
				badges.set(type, { id: type, title: type, image: url, users });
			}
		}
		return {
			badges: [...badges.values()].sort(
				(left, right) => Number(duplicates.has(left.id)) - Number(duplicates.has(right.id))
			)
		};
	}
});
