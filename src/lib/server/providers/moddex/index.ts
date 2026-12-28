import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'moddex';
const API = 'https://api.moddex.tv/v1';

type ChatImages = Record<'1' | '2' | '4', string>;

/** Every badge that can be worn in chat, with the Twitch IDs wearing it */
interface RosterBadge {
	slug: string;
	name: string;
	animated: boolean;
	images: ChatImages;
	holders: number;
	users: string[];
}

interface ChatBadge {
	slug: string;
	name: string;
	animated: boolean;
	images: ChatImages;
}

interface ModdexUser {
	chatBadge: ChatBadge | null;
	wearableBadges: ChatBadge[];
}

export default defineProvider({
	id: 'moddex',
	name: NAME,
	website: 'https://moddex.tv',
	logo: '/logos/moddex.svg',
	async catalog() {
		const badges = await requestJson<RosterBadge[]>(NAME, `${API}/chat-badges`);
		if (!Array.isArray(badges)) throw new ProviderError(NAME, 502);
		return {
			badges: badges
				.filter(({ images }) => images?.['4']?.startsWith('https://'))
				.map(({ slug, name, animated, images, holders, users }) => ({
					id: slug,
					title: name,
					image: images['4'],
					animated: animated,
					count: holders,
					users: Array.isArray(users) ? users : []
				}))
		};
	},
	async user({ id }) {
		try {
			const { chatBadge, wearableBadges } = await requestJson<ModdexUser>(
				NAME,
				`${API}/users/by-id/${encodeURIComponent(id)}`
			);
			if (!Array.isArray(wearableBadges)) throw new ProviderError(NAME, 502);
			return {
				extraBadges: wearableBadges
					.filter(({ images }) => images?.['4']?.startsWith('https://'))
					.map(({ slug, name, animated, images }) => ({
						id: slug,
						title: name,
						image: images['4'],
						animated: animated
					})),
				activeBadges: chatBadge ? [chatBadge.slug] : []
			};
		} catch (error) {
			if (error instanceof ProviderError && error.status === 404) return {};
			throw error;
		}
	}
});
