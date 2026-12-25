import { type CatalogBadge, type BadgeInput, defineProvider } from '../types';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { unlockedEffects, effects } from './effects';
import { shared } from '#lib/server/cache.ts';
import { log } from '#lib/server/logger.ts';
import { lookupUser } from './lookup';

const NAME = 'BetterTTV';

interface Member {
	providerId: string;
	badge: { type: number; description: string; svg: string };
}

interface ProBadge {
	id: string;
	url: string;
	/** Unlocks it along with every lower tier */
	tier: number;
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

/** BetterTTV doesn't list the Pro badges. StreamNook collects them, so some can be missing */
const proBadges = shared('bttv:pro', async () => {
	const { badges } = await requestJson<{ badges?: ProBadge[] }>(
		'StreamNook',
		'https://streamnook.app/api/v1/bttv-pro/badges'
	);
	if (!Array.isArray(badges)) throw new ProviderError('StreamNook', 502);

	return badges
		.filter(({ id, url, tier }) => id && url?.startsWith('https://') && tier > 0)
		.sort((a, b) => a.tier - b.tier);
});

const getProBadges = (): Promise<ProBadge[]> =>
	proBadges.get().catch((err) => {
		log.warn(NAME, 'Could not list the Pro badges', err);
		return [];
	});

const toBadge = ({ id, url, tier }: ProBadge): BadgeInput => ({
	id,
	title: `BetterTTV Pro (Tier ${tier})`,
	image: url,
	slot: 'pro'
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
			proBadges.renew().catch(getProBadges),
			effects.renew().catch(() => effects.get())
		]);
		return { badges: [...base, ...pro.map(toBadge)], paints };
	},
	async user({ id }) {
		const [user, badges, listed, paints] = await Promise.all([
			lookupUser(id),
			members.get().catch(() => []),
			getProBadges(),
			effects.get().catch(() => [])
		]);

		const base = badges.filter((badge) => badge.users?.includes(id)).map((badge) => badge.id);
		const image = user?.badge?.url?.startsWith('https://') ? user.badge.url : null;
		const effect = paints.find((paint) => paint.id === user?.usernameEffect)?.id ?? null;
		if (!user || (!user.pro && !image && !effect)) return { activeBadges: base };

		// Pro cosmetics stay unlocked after the subscription ends, the worn tier unlocks every lower one
		const worn = listed.find((badge) => badge.url === image);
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
