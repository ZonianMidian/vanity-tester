import type { UserIdentity } from '#lib/types/cosmetics.ts';

import { ProviderError, requestJson } from '#lib/server/http.ts';
import { type BadgeInput, defineProvider } from '../types';
import { createTranslator } from '#lib/server/i18n.ts';
import { twitchQuery } from '#lib/server/twitch.ts';
import { resolveUser } from '#lib/server/users.ts';
import { shared } from '#lib/server/cache.ts';
import { log } from '#lib/server/logger.ts';

const NAME = 'Twitch';
const IVR = 'https://api.ivr.fi/v2/twitch/badges';
const COUNTS = 'https://api.potat.app/twitch/badges';
const FIELDS = '{ setID version title description imageURL(size: QUADRUPLE) }';

const roles = ['broadcaster', 'lead_moderator', 'moderator', 'vip'];
const subscriber = ['subscriber', 'founder'];

/** Twitch lists these roles globally, but channels assign them */
const channelRoles = [...roles, 'artist-badge'];
const channelSets = new Set([
	...channelRoles,
	...subscriber,
	'sub-gifter',
	'sub-gift-leader',
	'bits-leader',
	'clips-leader',
	'hype-train',
	'moments',
	'bits'
]);

/** Two global subscriber badge versions differ from their month counts */
const legacyMonths: Record<string, number> = { 4: 6, 5: 9 };

interface GqlBadge {
	setID: string;
	version: string;
	title: string;
	description: string | null;
	imageURL: string;
}

interface IvrSet {
	set_id: string;
	versions: { id: string; title: string; description: string | null; image_url_4x: string }[];
}

interface PotatBadge {
	badge: string;
	version: string | number;
	user_count: number;
}

interface Viewer {
	targetUser: {
		login: string;
		selectedBadge: GqlBadge | null;
		displayBadges: GqlBadge[];
	} | null;
	channel: { login: string } | null;
	activeUser: { id: string } | null;
	activeChannel: { id: string } | null;
	channelViewer: { earnedBadges: GqlBadge[] } | null;
}

/** Campaign badges belong only to the channel that created them */
const isCampaign = (id: string): boolean => id.startsWith('campaign-');
const belongsToChannel = (set: string): boolean => channelSets.has(set) || isCampaign(set);

function slotOf(set: string): string {
	if (set === 'staff') return 'staff';
	if (roles.includes(set)) return 'role';
	if (subscriber.includes(set)) return 'subscriber';
	return 'base';
}

const getId = ({ setID, version }: GqlBadge): string => `${setID}/${version}`;

const versionNumber = (version: string): number => Number(version.match(/\d+/)?.[0] ?? -1);

function getTitle({ setID, version, title }: GqlBadge, locale: string): string {
	const { t, number, months } = createTranslator(locale);

	if (setID === 'subscriber') {
		const tier = Math.max(1, Math.floor(Number(version) / 1000));
		const amount = legacyMonths[version] ?? Number(version) % 1000;
		const name =
			amount > 1
				? t('badge.subscriber_for', { duration: months(amount) })
				: t('badge.subscriber');

		return tier > 1 ? t('badge.tier', { name, tier }) : name;
	}

	if (setID === 'bits' && /^cheer \d+$/i.test(title)) {
		const count = Number(version);
		return t('badge.bits', { count, amount: number(count) });
	}

	return title;
}

function toBadge(badge: GqlBadge, locale: string): BadgeInput {
	const { setID, title, description, imageURL } = badge;
	const isUseful = setID !== 'subscriber' && description !== title;

	return {
		id: getId(badge),
		title: getTitle(badge, locale),
		description: (isUseful && description?.trim()) || undefined,
		image: imageURL,
		slot: slotOf(setID),
		// Twitch has no animated badges
		animated: false
	};
}

function toBadges(items: GqlBadge[], locale: string): BadgeInput[] {
	const sets = Map.groupBy(
		items.filter(({ imageURL }) => imageURL?.startsWith('https://')),
		({ setID }) => setID
	);

	return [...sets.values()].flatMap((versions) =>
		versions
			.sort((a, b) => versionNumber(a.version) - versionNumber(b.version))
			.map((badge) => toBadge(badge, locale))
	);
}

async function fetchFromIvr(path: string): Promise<GqlBadge[]> {
	const sets = await requestJson<IvrSet[]>('IVR', `${IVR}/${path}`);
	if (!Array.isArray(sets)) throw new ProviderError('IVR', 502);

	return sets.flatMap(({ set_id, versions }) =>
		versions.map(({ id, title, description, image_url_4x }) => ({
			setID: set_id,
			version: id,
			title,
			description,
			imageURL: image_url_4x
		}))
	);
}

async function listBadges(
	task: Promise<GqlBadge[] | undefined>,
	backup: string,
	locale: string
): Promise<BadgeInput[]> {
	try {
		const items = await task;
		if (!Array.isArray(items)) throw new ProviderError(NAME, 502);
		return toBadges(items, locale);
	} catch (err) {
		log.warn(NAME, 'Could not list the badges, trying IVR', err);
		return toBadges(await fetchFromIvr(backup), locale);
	}
}

/** Twitch doesn't say how many users have each badge */
const counts = shared('twitch:counts', async () => {
	const { data } = await requestJson<{ data?: PotatBadge[] }>('PotatBotat', COUNTS);
	if (!Array.isArray(data)) throw new ProviderError('PotatBotat', 502);

	return Object.fromEntries(
		data.map(({ badge, version, user_count }) => [`${badge}/${version}`, user_count])
	);
});

const globals = (locale: string) =>
	shared(`twitch:globals:${locale}`, async () => {
		const query = twitchQuery<{ badges?: GqlBadge[] }>(`{ badges ${FIELDS} }`, {}, locale);
		const [badges, owners] = await Promise.all([
			listBadges(
				query.then((data) => data.badges),
				'global',
				locale
			),
			counts.get().catch((): Record<string, number> => ({}))
		]);

		return badges
			.filter(({ id }) => !isCampaign(id))
			.map((badge) => ({ ...badge, count: owners[badge.id] }));
	});

/** Channel roles reuse the global badge images but have no channel-specific counts */
async function listGiven(locale: string, sets = channelRoles): Promise<BadgeInput[]> {
	const badges = await globals(locale).get();

	return sets
		.flatMap((set) => badges.filter(({ id }) => id.startsWith(`${set}/`)))
		.map((badge) => ({ ...badge, count: null }));
}

/** `channelViewer` requires logins. Check both against their IDs to catch renames */
async function getViewer(
	user: UserIdentity,
	channel: UserIdentity,
	locale: string,
	retry = true
): Promise<Record<'selected' | 'displayed' | 'earned', GqlBadge[]>> {
	const data = await twitchQuery<Viewer>(
		`query Viewer($id: ID!, $login: String!, $channelId: ID!, $channelLogin: String!) {
			targetUser: user(id: $id, lookupType: ALL) {
				login
				selectedBadge ${FIELDS}
				displayBadges(channelID: $channelId) ${FIELDS}
			}
			channel: user(id: $channelId, lookupType: ALL) { login }
			activeUser: user(id: $id) { id }
			activeChannel: user(id: $channelId) { id }
			channelViewer(userLogin: $login, channelLogin: $channelLogin) { earnedBadges ${FIELDS} }
		}`,
		{ id: user.id, login: user.login, channelId: channel.id, channelLogin: channel.login },
		locale
	);
	const { targetUser, channelViewer } = data;

	const renamed =
		(targetUser && targetUser.login !== user.login) ||
		(data.channel && data.channel.login !== channel.login);

	if (renamed && retry) {
		const [newUser, newChannel] = await Promise.all(
			[user, channel].map(({ id }) => resolveUser(`id:${id}`, { maxAge: 0 }))
		);
		return getViewer(newUser, newChannel, locale, false);
	}

	// Twitch omits `channelViewer` when either account is banned
	const banned = !data.activeUser || !data.activeChannel;
	const earned = channelViewer?.earnedBadges ?? (banned ? [] : null);

	if (!Array.isArray(targetUser?.displayBadges) || !Array.isArray(earned)) {
		throw new ProviderError(NAME, 502);
	}

	return {
		selected: targetUser.selectedBadge ? [targetUser.selectedBadge] : [],
		displayed: targetUser.displayBadges,
		earned
	};
}

const unique = (badges: GqlBadge[]): GqlBadge[] => [
	...new Map(badges.map((badge) => [getId(badge), badge])).values()
];

export default defineProvider({
	id: 'twitch',
	name: NAME,
	website: 'https://twitch.tv',
	logo: '/logos/twitch.svg',
	order: 1,
	slots: ['staff', 'role', 'subscriber', 'base'],
	localized: true,
	catalog: async (locale) => ({ badges: await globals(locale).renew() }),
	async channel({ id }, locale) {
		const query = twitchQuery<{ user: { broadcastBadges: GqlBadge[] } | null }>(
			`query Channel($id: ID!) { user(id: $id, lookupType: ALL) { broadcastBadges ${FIELDS} } }`,
			{ id },
			locale
		);
		const [given, own] = await Promise.all([
			listGiven(locale),
			listBadges(
				query.then(({ user }) => user?.broadcastBadges),
				`channel?id=${id}`,
				locale
			)
		]);

		return { badges: [...given, ...own] };
	},
	async channelUser(channel, user, locale) {
		const { displayed, earned } = await getViewer(user, channel, locale);
		const local = unique([...earned, ...displayed]).filter(({ setID }) =>
			belongsToChannel(setID)
		);
		const has = (set: string) => local.some(({ setID }) => setID === set);

		// Twitch omits the regular moderator badge for leads, who can wear either
		const implied =
			has('lead_moderator') && !has('moderator')
				? await listGiven(locale, ['moderator']).catch(() => [])
				: [];

		return {
			badges: [...toBadges(local, locale), ...implied],
			active: displayed.map(getId),
			complete: true
		};
	},
	async user(user, locale) {
		const { selected, displayed, earned } = await getViewer(user, user, locale);
		const worn = [...displayed.filter(({ setID }) => setID === 'staff'), ...selected];
		const badges = unique([...earned, ...displayed, ...worn]);

		return {
			extraBadges: toBadges(
				badges.filter(({ setID }) => !belongsToChannel(setID)),
				locale
			),
			activeBadges: worn.map(getId)
		};
	}
});
