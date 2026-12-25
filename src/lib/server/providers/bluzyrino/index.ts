import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider, type KnownUser } from '../types';

const NAME = 'Bluzyrino';

interface Registry {
	catalog: { id: string; category: string; tooltip: string; image_url_4x: string }[];
	badges: { id: string; users: string[] }[];
	available: Record<string, string[]>;
}

export default defineProvider({
	id: 'bluzyrino',
	name: NAME,
	website: 'https://bluzyrino.com',
	detectMotion: ['badge'],
	logo: '/logos/bluzyrino.svg',
	slots: ['founder', 'donor', 'special'],
	async catalog() {
		const { catalog, badges, available } = await requestJson<Registry>(
			NAME,
			'https://bluzyrino-badge-registry.blu901-55.workers.dev/v1/badges'
		);
		if (!Array.isArray(catalog) || !Array.isArray(badges) || !available) {
			throw new ProviderError(NAME, 502);
		}

		const owners = Object.entries(available);

		return {
			badges: catalog
				.filter(({ image_url_4x }) => image_url_4x?.startsWith('https://'))
				.map(({ id, category, tooltip, image_url_4x }) => ({
					id,
					title: tooltip,
					image: image_url_4x,
					slot: category,
					users: owners.flatMap(([user, ids]) => (ids.includes(id) ? [user] : []))
				})),
			users: Object.fromEntries(
				owners.map(([user]): [string, KnownUser] => [
					user,
					{
						active: badges
							.filter(({ users }) => users.includes(user))
							.map(({ id }) => id)
					}
				])
			)
		};
	}
});
