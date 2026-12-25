import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Twir';
const WEBSITE = 'https://twir.app';

interface TwirBadge {
	id: string;
	name: string;
	url: string;
	users: string[];
	ffzSlot: number;
}

/** In the order of `ffzSlot`, all of them can be worn at once */
const slots = ['bot', 'contributor', 'translator', 'team', 'supporter', 'base'];
const FIRST_SLOT = 256;

export default defineProvider({
	id: 'twir',
	name: NAME,
	website: WEBSITE,
	detectMotion: ['badge'],
	logo: '/logos/twir.svg',
	slots,
	async catalog() {
		const badges = await requestJson<TwirBadge[]>(NAME, `${WEBSITE}/api/v1/public/badges`);
		if (!Array.isArray(badges)) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ url }) => url?.startsWith('https://'))
				.map(({ id, name, url, users, ffzSlot }) => ({
					id,
					title: name,
					image: url,
					slot: slots[ffzSlot - FIRST_SLOT] ?? 'base',
					users
				}))
		};
	}
});
