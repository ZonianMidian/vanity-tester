import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider, type KnownUser } from '../types';

const NAME = 'cyex deck';
const API = 'https://api.cyex.tv/v1/deck/badges';
const PERSONAL = 'custom';

interface DeckImage {
	animated: boolean;
	files: { name: string; url: string }[];
}

interface DeckBadge {
	id: string;
	tooltip: string;
	/** `null` on the personal badge, where each user has their own */
	image: DeckImage | null;
}

interface Holder {
	platform_user_id: string;
	/** Only the badges the user shows */
	badges: { badge_id: string; image: DeckImage | null; number: number | null }[];
}

/** Still badges only come as PNG */
function imageUrl(image: DeckImage | null): string | undefined {
	const url = ['4x.webp', '4x.png']
		.map((name) => image?.files.find((file) => file.name === name)?.url)
		.find(Boolean);
	return url?.startsWith('https://') ? url : undefined;
}

export default defineProvider({
	id: 'cyexdeck',
	name: NAME,
	website: 'https://cyex.app/deck',
	logo: '/logos/cyexdeck.svg',
	slots: ['base', PERSONAL],
	async catalog() {
		const [{ badges }, { users }] = await Promise.all([
			requestJson<{ badges: DeckBadge[] }>(NAME, API),
			requestJson<{ users: Holder[] }>(NAME, `${API}/users?platform=twitch`)
		]);
		if (!Array.isArray(badges) || !Array.isArray(users)) throw new ProviderError(NAME, 502);

		const titles = new Map(badges.map(({ id, tooltip }) => [id, tooltip]));
		const details: Record<string, KnownUser> = {};
		for (const { platform_user_id: id, badges: worn } of users) {
			const own = worn.find((badge) => badge.badge_id === PERSONAL)?.image ?? null;
			const image = imageUrl(own);
			const title = titles.get(PERSONAL) ?? 'cyex Plus';
			details[id] = {
				badges:
					own && image
						? [{ id, title, image, animated: own.animated, slot: PERSONAL }]
						: [],
				titles: Object.fromEntries(
					worn.flatMap(({ badge_id, number }) =>
						number ? [[badge_id, `${titles.get(badge_id)} #${number}`]] : []
					)
				)
			};
		}

		return {
			badges: badges.flatMap(({ id, tooltip, image }) => {
				const url = imageUrl(image);
				if (!image || !url) return [];
				return {
					id,
					title: tooltip,
					image: url,
					animated: image.animated,
					users: users.flatMap((user) =>
						user.badges.some((badge) => badge.badge_id === id)
							? user.platform_user_id
							: []
					)
				};
			}),
			users: details
		};
	}
});
