import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Chatsen';

interface Resources {
	badges: { name: string; title: string; description?: string; image: string }[];
	users: { id: string; badges: { badgeName: string }[] }[];
}

interface ApiBadge {
	id: string;
	name: string;
	description?: string;
	mipmap?: string[];
	users: string[];
}

function slot(name: string) {
	if (name === 'developer') return 'developer';
	if (name === 'early_bird' || name === 'relaxo') return 'early';
	if (name.startsWith('patreon_tier')) return 'patreon';
	return 'base';
}

export default defineProvider({
	id: 'chatsen',
	name: NAME,
	website: 'https://chatsen.app',
	detectMotion: ['badge'],
	logo: '/logos/chatsen.svg',
	order: 10,
	slots: ['developer', 'early', 'base', 'patreon'],
	async catalog() {
		const [data, tiers] = await Promise.all([
			requestJson<Resources>(
				NAME,
				'https://raw.githubusercontent.com/chatsen/resources/master/assets/data.json'
			),
			requestJson<ApiBadge[]>(NAME, 'https://api.chatsen.app/account/badges', {
				timeout: 3500
			}).catch(() => null)
		]);
		if (!Array.isArray(data?.badges) || !Array.isArray(data.users))
			throw new ProviderError(NAME, 502);
		const owners = new Map(data.badges.map(({ name }) => [name, new Set<string>()]));
		for (const { id, badges } of data.users) {
			if (!Array.isArray(badges)) continue;
			for (const { badgeName } of badges) owners.get(badgeName)?.add(id);
		}
		const badges = data.badges.filter(({ image }) => image?.startsWith('https://'));
		for (const { id, name, description, mipmap, users } of Array.isArray(tiers) ? tiers : []) {
			if (typeof name !== 'string' || !Array.isArray(users)) continue;
			const tier = name.match(/^Chatsen Patreon:? Tier (\d+)$/)?.[1];
			const badge = tier
				? `patreon_tier${tier}`
				: data.badges.find((item) => item.name === id || item.title === name)?.name;
			const image = mipmap?.at(-1);
			if (!badge && image?.startsWith('https://') && !owners.has(id)) {
				badges.push({ name: id, title: name, description, image });
				owners.set(id, new Set());
			}
			for (const user of users) owners.get(badge ?? id)?.add(user);
		}
		return {
			badges: badges.map(({ name, title, description, image }) => ({
				id: name,
				title,
				description: description || undefined,
				image,
				slot: slot(name),
				users: [...owners.get(name)!],
				...(!tiers && { count: null })
			}))
		};
	}
});
