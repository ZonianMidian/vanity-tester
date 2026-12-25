import { type PaintDocument, computePaintStyle, type PaintTexture } from './paint';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'JilTV';
const API = 'https://api.jiltv.app/v1';
const CDN = 'https://cdn.jiltv.app';

interface Catalog {
	badges: { id: string; name: string; data: { image: string } }[];
	paints: {
		id: string;
		name: string;
		data: PaintDocument;
		texture?: PaintTexture | null;
	}[];
}

interface Item {
	id: string;
}

interface Account {
	badge: Item | null;
	paint: Item | null;
	ownedBadges: { badge: Item | null }[];
	ownedPaints: { paint: Item | null }[];
}

interface Owners {
	data?: Record<'badges' | 'paints', { id: string; ownerCount: number }[]>;
}

interface Outfits {
	users: Record<string, { b?: string; p?: string }>;
}

const query = <T>(query: string, variables = {}): Promise<T> =>
	requestJson<T>(NAME, `${API}/graphql`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ query, variables })
	});

async function countOwners(): Promise<Map<string, number>> {
	const { data } = await query<Owners>(
		'{ badges { id ownerCount } paints { id ownerCount } }'
	).catch((): Owners => ({}));

	return new Map(
		[...(data?.badges ?? []), ...(data?.paints ?? [])].map(({ id, ownerCount }) => [
			id,
			ownerCount
		])
	);
}

const QUERY = `query User($id: String!) {
	userByPlatform(platform: TWITCH, platformId: $id) {
		badge { id }
		paint { id }
		ownedBadges { badge { id } }
		ownedPaints { paint { id } }
	}
}`;

export default defineProvider({
	id: 'jiltv',
	name: NAME,
	website: 'https://jiltv.app',
	detectMotion: ['badge', 'paint'],
	logo: '/logos/jiltv.svg',
	order: 6,
	async catalog() {
		const [{ badges, paints }, owners] = await Promise.all([
			requestJson<Catalog>(NAME, `${API}/cosmetics/catalog`),
			countOwners()
		]);
		if (!Array.isArray(badges) || !Array.isArray(paints)) throw new ProviderError(NAME, 502);

		return {
			badges: badges
				.filter(({ data }) => /^[\w.-]+$/.test(data.image))
				.map(({ id, name, data }) => ({
					id,
					title: name,
					image: `${CDN}/badges/${data.image}`,
					count: owners.get(id)
				})),
			paints: paints.map(({ id, name, data, texture }) => ({
				id,
				title: name,
				style: computePaintStyle(data, texture),
				count: owners.get(id)
			}))
		};
	},
	async user({ id }) {
		const { data } = await query<{ data?: { userByPlatform: Account | null } }>(QUERY, { id });
		if (!data) throw new ProviderError(NAME, 502);

		const account = data.userByPlatform;
		if (!account) return {};

		return {
			badges: account.ownedBadges.flatMap(({ badge }) => badge?.id ?? []),
			paints: account.ownedPaints.flatMap(({ paint }) => paint?.id ?? []),
			activeBadges: account.badge ? [account.badge.id] : [],
			activePaint: account.paint?.id ?? null
		};
	},
	/** Supporters can wear something else in each channel */
	async channelUser(channel, { login }) {
		const params = new URLSearchParams({ logins: login, channel: channel.login });
		const { users } = await requestJson<Outfits>(NAME, `${API}/cosmetics/twitch?${params}`);
		if (!users) throw new ProviderError(NAME, 502);

		const { b: badge, p: paint = null } = users[login] ?? {};
		return { badges: [], active: badge ? [badge] : [], activePaint: paint, complete: true };
	}
});
