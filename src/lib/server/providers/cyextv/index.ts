import { computePaintStyle, type CyexImage, type CyexPaint, imageUrl } from './paint';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'cyex tv';
const API = 'https://api.cyex.tv/v1/gql';

const catalogQuery = `{
	cosmetics {
		badges { id name tooltip image { ...Image } }
		paints {
			id name kind angle repeat shape color
			stops { at color }
			shadows { x y radius color }
			image { ...Image }
		}
	}
	cosmeticCounts { badges { id owners } paints { id owners } }
	shopItems { badges { id } paints { id } }
}
fragment Image on CosmeticImage { animated files { url } }`;

const userQuery = `query User($id: String!) {
	userByConnection(platform: TWITCH, id: $id) {
		badgeId
		paintId
		cosmeticCollection { badges { id } paints { id } }
	}
}`;

interface Cosmetics<Badge, Paint = Badge> {
	badges: Badge[];
	paints: Paint[];
}

interface Catalog {
	cosmetics: Cosmetics<
		{ id: string; name: string; tooltip: string; image: CyexImage },
		CyexPaint
	>;
	cosmeticCounts: Cosmetics<{ id: string; owners: number }>;
	shopItems: Cosmetics<{ id: string }>[];
}

interface User {
	badgeId: string | null;
	paintId: string | null;
	/** Everything the user owns, even when their profile hides it */
	cosmeticCollection: Cosmetics<{ id: string }>;
}

const isCosmetics = (value?: Partial<Cosmetics<unknown>>): boolean =>
	Array.isArray(value?.badges) && Array.isArray(value.paints);

async function graphql<T>(query: string, variables?: Record<string, string>): Promise<T> {
	const { data, errors } = await requestJson<{ data?: T; errors?: unknown[] }>(NAME, API, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ query, variables })
	});
	if (!data || errors?.length) throw new ProviderError(NAME, 502);
	return data;
}

export default defineProvider({
	id: 'cyextv',
	name: NAME,
	website: 'https://cyex.tv',
	logo: '/logos/cyextv.svg',
	async catalog() {
		const { cosmetics, cosmeticCounts, shopItems } = await graphql<Catalog>(catalogQuery);
		if (!isCosmetics(cosmetics) || !isCosmetics(cosmeticCounts) || !Array.isArray(shopItems)) {
			throw new ProviderError(NAME, 502);
		}

		const owners = new Map(
			[...cosmeticCounts.badges, ...cosmeticCounts.paints].map((item) => [
				item.id,
				item.owners
			])
		);
		const onSale = new Set(
			shopItems.flatMap(({ badges, paints }) => [...badges, ...paints].map(({ id }) => id))
		);
		const release = (id: string) => ({
			count: owners.get(id),
			unpublished: owners.get(id) === 0 && !onSale.has(id)
		});

		return {
			badges: cosmetics.badges.flatMap(({ id, name, tooltip, image }) => {
				const url = imageUrl(image);
				return url
					? {
							id,
							title: name,
							description: tooltip || undefined,
							image: url,
							animated: image.animated,
							...release(id)
						}
					: [];
			}),
			paints: cosmetics.paints.map((paint) => ({
				id: paint.id,
				title: paint.name,
				style: computePaintStyle(paint),
				animated: paint.image?.animated ?? false,
				...release(paint.id)
			}))
		};
	},
	async user({ id }) {
		const { userByConnection: user } = await graphql<{ userByConnection: User | null }>(
			userQuery,
			{ id }
		);
		if (user === null) return {};
		if (!isCosmetics(user?.cosmeticCollection)) throw new ProviderError(NAME, 502);

		const { cosmeticCollection, badgeId, paintId } = user;
		return {
			badges: cosmeticCollection.badges.map((badge) => badge.id),
			paints: cosmeticCollection.paints.map((paint) => paint.id),
			activeBadges: badgeId ? [badgeId] : [],
			activePaint: paintId
		};
	}
});
