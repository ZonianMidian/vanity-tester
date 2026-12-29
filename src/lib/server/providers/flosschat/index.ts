import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'FlossChat';
const WEBSITE = 'https://flosschat.app';

interface FlossBadge {
	id: string;
	title: string;
	/** Animated, the still ones are in `staticUrls` */
	urls: Record<'1x' | '2x' | '3x' | '4x', string>;
	/** Only those wearing it */
	users: string[];
}

export default defineProvider({
	id: 'flosschat',
	name: NAME,
	website: WEBSITE,
	logo: '/logos/flosschat.webp',
	async catalog() {
		const { badges } = await requestJson<{ badges: FlossBadge[] }>(
			NAME,
			`${WEBSITE}/api/v1/badges`
		);
		if (!Array.isArray(badges)) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ urls }) => urls?.['4x']?.startsWith('https://'))
				.map(({ id, title, urls, users }) => ({
					id,
					title,
					image: urls['4x'],
					animated: true,
					users
				}))
		};
	}
});
