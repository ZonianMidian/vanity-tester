import { type CatalogBadge, defineProvider, type KnownUser } from '../types';
import { ProviderError, requestJson } from '#lib/server/http.ts';

const NAME = 'Homies';
const WEBSITE = 'https://chatterinohomies.com';

interface Role {
	tooltip: string;
	image3: string;
	users: string[];
}

interface PersonalBadge {
	userId: string;
	image3: string;
}

async function list<Badge>(url: string) {
	const data = await requestJson<{ badges: Badge[] }>(NAME, url);
	if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);
	return data.badges;
}

function merge(roles: Role[]) {
	const badges = new Map<string, CatalogBadge>();
	for (const { tooltip, image3, users } of roles) {
		if (!image3?.startsWith('https://') || !Array.isArray(users)) continue;
		const badge = badges.get(tooltip) ?? {
			id: tooltip,
			title: tooltip,
			image: image3,
			slot: 'base'
		};
		badge.users = [...new Set([...(badge.users ?? []), ...users.filter(Boolean)])];
		badges.set(tooltip, badge);
	}
	return [...badges.values()];
}

export default defineProvider({
	id: 'homies',
	name: NAME,
	website: WEBSITE,
	detectMotion: ['badge'],
	logo: '/logos/homies.svg',
	slots: ['user', 'base'],
	async catalog() {
		const [first, second, personal] = await Promise.all([
			list<Role>('https://itzalex.github.io/badges').catch(() => []),
			list<Role>('https://itzalex.github.io/badges2').catch(() => []),
			list<PersonalBadge>(`${WEBSITE}/api/badges/list`)
		]);
		const badges = merge([...first, ...second]);
		if (!badges.length) throw new ProviderError(NAME, 502);
		const users: Record<string, KnownUser> = {};
		for (const { userId, image3 } of personal) {
			if (!/^\d+$/.test(userId) || !image3?.startsWith('https://')) continue;
			users[userId] = {
				badges: [{ id: userId, title: 'Homies {user} Badge', image: image3, slot: 'user' }]
			};
		}
		return { badges, users };
	}
});
