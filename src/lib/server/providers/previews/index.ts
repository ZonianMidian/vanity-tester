import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Previews';
const WEBSITE = 'https://previews-app.com';
const API = `${WEBSITE}/api/badges`;

interface PreviewsBadge {
	id: string;
	title: string;
	description: string;
	min_months: number;
	image: string;
}

export default defineProvider({
	id: 'previews',
	name: NAME,
	website: WEBSITE,
	logo: '/logos/previews.svg',
	async catalog() {
		const { badges } = await requestJson<{ badges: PreviewsBadge[] }>(NAME, `${API}/`);
		if (!Array.isArray(badges)) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ image }) => image?.startsWith('https://'))
				.map(({ id, title, description, min_months, image }) => ({
					id,
					title: min_months ? description.replace(/ - (.+)$/, ' ($1)') : title,
					description,
					image,
					animated: false
				}))
		};
	},
	async user({ login }) {
		const { badge } = await requestJson<{ badge: { id: string } | null }>(
			NAME,
			`${API}/twitch/${encodeURIComponent(login)}/`
		);
		return { badges: badge ? [badge.id] : [] };
	}
});
