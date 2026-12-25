import { type CatalogBadge, defineProvider, type KnownUser } from '../types';
import { ProviderError, requestJson, requestOk } from '#lib/server/http.ts';
import { parseColor } from '#lib/cosmetics.ts';
import { createHash } from 'node:crypto';

const NAME = 'FrankerFaceZ: AP';
const API = 'https://api.ffzap.com/v1';
const TITLE = 'FFZ:AP Supporter';

const CUSTOM_TIER = 3;
const BATCH_SIZE = 5;
const helpers: Record<string, string> = {
	26964566: 'FFZ:AP Developer', // Lordmau5
	11819690: 'FFZ:AP Helper', // Jugachi
	36442149: 'FFZ:AP Helper', // mieDax
	29519423: 'FFZ:AP Helper', // Quanto
	22025290: 'FFZ:AP Helper', // trihex
	4867723: 'FFZ:AP Helper' // Wolsk
};

interface Supporter {
	id: string;
	tier: number;
	badge_color?: string;
	badge_is_colored?: number;
}

interface CustomBadge extends CatalogBadge {
	users: string[];
	titles: Set<string>;
}

/** Each supporter has a distinct URL, even when the image is identical */
async function fingerprint(url: string): Promise<string | null> {
	try {
		const response = await requestOk(NAME, url);
		return createHash('sha256')
			.update(await response.bytes())
			.digest('hex')
			.slice(0, 16);
	} catch {
		return null;
	}
}

const imageOf = (id: string): string => `${API}/user/badge/${id}/3`;

export default defineProvider({
	id: 'ffzap',
	name: NAME,
	website: 'https://ffzap.com',
	detectMotion: ['badge'],
	logo: '/logos/ffzap.webp',
	order: 4,
	async catalog() {
		const list = await requestJson<Supporter[]>(NAME, `${API}/supporters`);
		if (!Array.isArray(list)) throw new ProviderError(NAME, 502);

		const supporters = list.filter(({ id }) => /^\d+$/.test(id));
		const custom = supporters.filter(({ tier }) => tier === CUSTOM_TIER);
		const common = supporters.filter(({ tier }) => tier !== CUSTOM_TIER);

		const badges = new Map<string, CustomBadge>();
		const sharedUsers = common.map(({ id }) => id);
		const sharedHash = common.length ? await fingerprint(imageOf(common[0].id)) : null;
		const users: Record<string, KnownUser> = {};

		for (let offset = 0; offset < custom.length; offset += BATCH_SIZE) {
			const batch = custom.slice(offset, offset + BATCH_SIZE);
			const hashes = await Promise.all(batch.map(({ id }) => fingerprint(imageOf(id))));

			for (const [i, { id, badge_color, badge_is_colored }] of batch.entries()) {
				const title = helpers[id] ?? TITLE;
				const image = imageOf(id);
				const color = (badge_is_colored && parseColor(badge_color)) || undefined;
				const hash = hashes[i];

				if (!hash) {
					users[id] = { badges: [{ id, title, image, color }] };
					continue;
				}

				if (hash === sharedHash && !color) {
					sharedUsers.push(id);
					continue;
				}

				const key = color ? `${hash}-${color.slice(1)}` : hash;
				const known = badges.get(key);

				if (known) {
					known.users.push(id);
					known.titles.add(title);
				} else {
					badges.set(key, {
						id: key,
						title,
						image,
						color,
						users: [id],
						titles: new Set([title])
					});
				}
			}
		}

		const shared: CatalogBadge[] = common.length
			? [
					{
						id: 'supporter',
						title: TITLE,
						image: imageOf(common[0].id),
						users: sharedUsers
					}
				]
			: [];

		return {
			badges: [
				...shared,
				...Array.from(badges.values(), ({ titles, ...badge }) => ({
					...badge,
					title: titles.has(TITLE) ? TITLE : [...titles].join(' / ')
				}))
			],
			users
		};
	}
});
