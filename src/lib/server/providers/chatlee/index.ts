import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Chatlee';
const API = 'https://api.chatlee.lol/api/chatlee/badges';

interface ChatleeBadge {
	id: string;
	tooltip: string;
	image3: string;
	users?: string[];
}

interface UserBadge {
	badge_id: string;
	name: string;
	image_url: string;
	active: boolean;
}

export default defineProvider({
	id: 'chatlee',
	name: NAME,
	website: 'https://chatlee.lol',
	detectMotion: ['badge'],
	logo: '/logos/chatlee.svg',
	async catalog() {
		const data = await requestJson<{ badges: ChatleeBadge[] }>(NAME, `${API}/chatterino`);
		if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);
		return {
			badges: data.badges
				.filter(({ image3 }) => image3?.startsWith('https://'))
				.map(({ id, tooltip, image3, users }) => ({
					id,
					title: tooltip,
					image: image3,
					count: users?.length
				}))
		};
	},
	async user({ id }) {
		const data = await requestJson<UserBadge[]>(NAME, `${API}/user/${encodeURIComponent(id)}`);
		if (!Array.isArray(data)) throw new ProviderError(NAME, 502);
		const active = data.find((badge) => badge.active);
		return {
			extraBadges: data
				.filter(({ image_url }) => image_url?.startsWith('https://'))
				.map(({ badge_id, name, image_url }) => ({
					id: badge_id,
					title: name,
					image: image_url
				})),
			activeBadges: active ? [active.badge_id] : []
		};
	}
});
