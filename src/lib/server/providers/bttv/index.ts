import { type CatalogBadge, type BadgeInput, defineProvider } from '../types';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { unlockedEffects, effects } from './effects';
import { shared } from '#lib/server/cache.ts';
import { log } from '#lib/server/logger.ts';
import { lookupUser } from './lookup';

const NAME = 'BetterTTV';
const OWNERS = 'https://api.lilb.dev/bttv/owners';

interface Member {
	providerId: string;
	badge: { type: number; description: string; svg: string };
}

interface ProBadge {
	id: string;
	count: number;
	/** Unlocks it along with every lower tier */
	tier: number;
}

interface Owners {
	badges: ProBadge[];
	paints: { id: string; count: number }[];
}

const members = shared('bttv:members', async () => {
	const list = await requestJson<Member[]>(
		NAME,
		'https://api.betterttv.net/3/cached/badges/twitch'
	);
	if (!Array.isArray(list)) throw new ProviderError(NAME, 502);

	const badges = new Map<number, CatalogBadge>();
	for (const { providerId, badge } of list) {
		if (!badge?.svg?.startsWith('https://')) continue;
		const { type, description, svg } = badge;
		if (!badges.has(type))
			badges.set(type, { id: String(type), title: description, image: svg, users: [] });
		badges.get(type)?.users?.push(providerId);
	}

	return [...badges.values()].sort((a, b) => Number(a.id) - Number(b.id));
});

/** BetterTTV doesn't list the Pro badges or how many users have each cosmetic */
const owners = shared('bttv:owners', async (): Promise<Owners> => {
	const { badges, paints } = await requestJson<Partial<Owners>>('BetterTTV owners', OWNERS);
	if (!Array.isArray(badges) || !Array.isArray(paints)) {
		throw new ProviderError('BetterTTV owners', 502);
	}

	return {
		badges: badges
			.filter(({ id, tier }) => /^[\da-f-]+$/i.test(id) && tier > 0)
			.sort((a, b) => a.tier - b.tier),
		paints
	};
});

const getOwners = (): Promise<Owners> =>
	owners.get().catch((err) => {
		log.warn(NAME, 'Could not list the Pro badges', err);
		return { badges: [], paints: [] };
	});

const imageOf = (id: string): string => `https://cdn.betterttv.net/badges/pro/${id}.webp`;

const toBadge = ({ id, count, tier }: ProBadge): BadgeInput => ({
	id,
	title: `BetterTTV Pro (Tier ${tier})`,
	image: imageOf(id),
	slot: 'pro',
	count
});

export default defineProvider({
	id: 'bttv',
	name: NAME,
	website: 'https://betterttv.com',
	detectMotion: ['badge', 'paint'],
	logo: '/logos/bttv.svg',
	order: 2,
	slots: ['base', 'pro'],
	async catalog() {
		const [base, pro, paints] = await Promise.all([
			members.renew(),
			owners.renew().catch(getOwners),
			effects.renew().catch(() => effects.get())
		]);
		const counts = new Map(pro.paints.map(({ id, count }) => [id, count]));

		return {
			badges: [...base, ...pro.badges.map(toBadge)],
			paints: paints.map((paint) => ({ ...paint, count: counts.get(paint.id) }))
		};
	},
	async user({ id }) {
		const [user, badges, { badges: listed }, paints] = await Promise.all([
			lookupUser(id),
			members.get().catch(() => []),
			getOwners(),
			effects.get().catch(() => [])
		]);

		const base = badges.filter((badge) => badge.users?.includes(id)).map((badge) => badge.id);
		const image = user?.badge?.url?.startsWith('https://') ? user.badge.url : null;
		const effect = paints.find((paint) => paint.id === user?.usernameEffect)?.id ?? null;
		if (!user || (!user.pro && !image && !effect)) return { activeBadges: base };

		// Pro cosmetics stay unlocked after the subscription ends, the worn tier unlocks every lower one
		const worn = listed.find((badge) => imageOf(badge.id) === image);
		const tier = worn?.tier ?? 0;

		const unlisted: BadgeInput[] = [];
		if (image && !worn) {
			const name = image.match(/([\w-]+)\.\w+$/)?.[1] ?? 'pro';
			unlisted.push({ id: name, title: 'BetterTTV Pro', image, slot: 'pro' });
		}

		return {
			badges: listed.filter((badge) => badge.tier <= tier).map((badge) => badge.id),
			extraBadges: unlisted,
			activeBadges: [
				...base,
				...(worn ? [worn.id] : []),
				...unlisted.map((badge) => badge.id)
			],
			paints: [...new Set([...unlockedEffects(paints, tier), ...(effect ? [effect] : [])])],
			activePaint: effect
		};
	}
});
