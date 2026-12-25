import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'PolandBOT';
const WEBSITE = 'https://devpoland.xyz';

/** `gambler_top` is "Top Gambler" */
const titleOf = (role: string): string =>
	role
		.split('_')
		.reverse()
		.map((word) => word[0].toUpperCase() + word.slice(1))
		.join(' ');

export default defineProvider({
	id: 'polandbot',
	name: NAME,
	website: `${WEBSITE}/polandbot/`,
	detectMotion: ['badge'],
	logo: '/logos/polandbot.svg',
	async catalog() {
		const roles = await requestJson<Record<string, string[]>>(NAME, `${WEBSITE}/api/roles`);
		const entries = Object.entries(roles ?? {}).filter(([, users]) => Array.isArray(users));
		if (!entries.length) throw new ProviderError(NAME, 502);

		return {
			badges: entries.map(([role, users]) => ({
				id: role,
				title: titleOf(role),
				image: `${WEBSITE}/badges/4x/${role}.webp`,
				users
			}))
		};
	}
});
