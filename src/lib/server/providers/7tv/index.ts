import { computePaintStyle, type PaintData, isAnimated, isCdnImage, proxied } from './paint';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { shared } from '#lib/server/cache.ts';
import { defineProvider } from '../types';

const NAME = '7TV';
const OWNERS = 'https://api.lilb.dev/cosmetic/owners';
const catalogQuery = `{
	badges { badges { id name description images { url frameCount } } }
	paints { paints { id name description data {
		layers {
			opacity
			ty {
				__typename
				... on PaintLayerTypeImage { images { url scale frameCount } }
				... on PaintLayerTypeSingleColor { color { hex } }
				... on PaintLayerTypeLinearGradient { angle repeating stops { at color { hex } } }
				... on PaintLayerTypeRadialGradient { shape repeating stops { at color { hex } } }
			}
		}
		shadows { color { hex } offsetX offsetY blur }
	} } }
}`;

const userQuery = `query User($id: String!) {
	users {
		userByConnection(platform: TWITCH, platformId: $id) {
			style { activePaint { id } activeBadge { id } }
			inventory(includeInaccessible: true) {
				paints { to { paint { id } } }
				badges { to { badge { id } } }
			}
			usable: inventory(includeInaccessible: false) {
				paints { to { paint { id } } }
				badges { to { badge { id } } }
			}
		}
	}
}`;

interface Catalog {
	badges: {
		badges: {
			id: string;
			name: string;
			description: string | null;
			images: { url: string; frameCount: number }[];
		}[];
	};
	paints: {
		paints: { id: string; name: string; description: string | null; data: PaintData }[];
	};
}

interface Owners {
	badges: { id: string; count: number }[];
	paints: { id: string; count: number }[];
}

interface Inventory {
	paints: { to: { paint: { id: string } | null } }[];
	badges: { to: { badge: { id: string } | null } }[];
}

interface User {
	style: { activePaint: { id: string } | null; activeBadge: { id: string } | null };
	/** Everything the user ever unlocked */
	inventory: Inventory;
	/** What can be worn right now, since most of it needs an active subscription */
	usable: Inventory;
}

const RETIRED_BADGE = /, V2$|\(old\)$/i;

/** Drafts are signed with the initials of their author, as in "Zen Garden oA" */
const DRAFT_PAINT = /\s[a-z]{1,2}\s*$|\b(old|test)\b/i;

/** Hundreds of private paints share the same 5 to 13 owners, while released ones start at 34 */
const MIN_PAINT_OWNERS = 20;

const isDraftPaint = (name: string, owners = MIN_PAINT_OWNERS): boolean =>
	DRAFT_PAINT.test(name) || owners < MIN_PAINT_OWNERS;

const isInventory = (value?: Partial<Inventory>): boolean =>
	Array.isArray(value?.badges) && Array.isArray(value.paints);

const badgeIds = ({ badges }: Inventory): string[] =>
	badges.flatMap(({ to }) => (to?.badge ? [to.badge.id] : []));

const paintIds = ({ paints }: Inventory): string[] =>
	paints.flatMap(({ to }) => (to?.paint ? [to.paint.id] : []));

async function graphql<Result>(query: string, variables?: Record<string, string>) {
	const result = await requestJson<{ data?: Result; errors?: unknown[] }>(
		NAME,
		'https://7tv.io/v4/gql',
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ query, variables })
		}
	);
	if (!result?.data || result.errors?.length) throw new ProviderError(NAME, 502);
	return result.data;
}

const owners = shared('7tv:owners', async () => {
	const { badges, paints } = await requestJson<Partial<Owners>>('7TV owners', OWNERS);
	if (!Array.isArray(badges) || !Array.isArray(paints)) {
		throw new ProviderError('7TV owners', 502);
	}

	return Object.fromEntries([...badges, ...paints].map(({ id, count }) => [id, count]));
});

const getOwners = (): Promise<Record<string, number>> =>
	owners
		.renew()
		.catch(() => owners.get())
		.catch(() => ({}));

export default defineProvider({
	id: '7tv',
	name: NAME,
	website: 'https://7tv.app',
	logo: '/logos/7tv.svg',
	order: 5,
	async catalog() {
		const [data, counts] = await Promise.all([graphql<Catalog>(catalogQuery), getOwners()]);
		if (!Array.isArray(data.badges?.badges) || !Array.isArray(data.paints?.paints)) {
			throw new ProviderError(NAME, 502);
		}
		return {
			badges: data.badges.badges.flatMap(({ id, name, description, images }) => {
				const image = images?.find(({ url }) => isCdnImage(url) && url.endsWith('4x.webp'));
				return image
					? [
							{
								id,
								title: name,
								description: description?.trim() || undefined,
								image: proxied(image.url, image.frameCount),
								count: counts[id],
								animated: image.frameCount > 1,
								unpublished: RETIRED_BADGE.test(name)
							}
						]
					: [];
			}),
			paints: data.paints.paints.map(({ id, name, description, data }) => {
				if (!Array.isArray(data?.layers) || !Array.isArray(data.shadows)) {
					throw new ProviderError(NAME, 502);
				}
				return {
					id,
					title: name,
					description: description?.trim() || undefined,
					style: computePaintStyle(data),
					count: counts[id],
					animated: isAnimated(data),
					unpublished: isDraftPaint(name, counts[id])
				};
			})
		};
	},
	async user({ id }) {
		const data = await graphql<{ users: { userByConnection: User | null } }>(userQuery, { id });
		const user = data.users?.userByConnection;
		if (user === null) return {};
		if (!user || !isInventory(user.inventory) || !isInventory(user.usable)) {
			throw new ProviderError(NAME, 502);
		}

		const { style, inventory, usable } = user;
		const badge = style?.activeBadge?.id;
		const paint = style?.activePaint?.id;

		return {
			badges: badgeIds(inventory),
			paints: paintIds(inventory),
			activeBadges: badge && badgeIds(usable).includes(badge) ? [badge] : [],
			activePaint: paint && paintIds(usable).includes(paint) ? paint : null
		};
	}
});
