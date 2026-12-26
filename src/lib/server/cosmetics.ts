import type {
	ChannelCosmetics,
	ProviderCatalog,
	UserCosmetics,
	ProviderInfo,
	UserIdentity,
	CosmeticRef,
	Catalog,
	Badge,
	Paint
} from '#lib/types/cosmetics.ts';
import type {
	ProviderDefinition,
	CatalogSource,
	CatalogBadge,
	PaintInput
} from './providers/types';
import type { CacheProfile, CacheOptions } from './cache';

import { type MotionSource, motionRevision, withMotion, readNow } from './motion';
import { supportedLocales, defaultLocale } from '#lib/i18n/index.ts';
import { createRef, slotKey } from '#lib/cosmetics.ts';
import { profiles, cached } from './cache';
import { translateTitle } from './titles';
import { providers } from './providers';
import { ProviderError } from './http';
import { log } from './logger';

const DEFAULT_SLOTS = ['base'];

export interface LookOptions {
	deferMotion?: boolean;
	maxAge?: number;
	locale?: string;
}

/** Cached sources also keep which of their badges and paints are animated */
const cachedSource = <T extends MotionSource>(
	provider: ProviderDefinition,
	key: string,
	profile: CacheProfile,
	fetcher: () => Promise<T>,
	options?: CacheOptions
): Promise<T> =>
	cached(key, profile, withMotion(key, profile, fetcher, provider.detectMotion), options);

/** Providers with untranslated data share one cache entry across locales */
const cacheScope = (provider: ProviderDefinition, locale: string): string =>
	provider.localized ? `${provider.id}:${locale}` : provider.id;

function toBadge(
	provider: ProviderDefinition,
	badge: CatalogBadge,
	locale: string,
	channel?: UserIdentity
): Badge {
	const { count = badge.users?.length, animated, unpublished } = badge;

	return {
		ref: createRef(provider.id, badge.id, channel?.id),
		provider: provider.id,
		id: badge.id,
		title: provider.localized ? badge.title : translateTitle(badge.title, locale),
		...(badge.description && { description: badge.description }),
		image: badge.image,
		slot: badge.slot ?? (provider.slots ?? DEFAULT_SLOTS)[0],
		...(badge.color && { color: badge.color }),
		...(channel && { channel: channel.login }),
		...(typeof count === 'number' && { count }),
		...(animated !== undefined && { animated }),
		...(unpublished && { unpublished })
	};
}

function toPaint(provider: ProviderDefinition, paint: PaintInput): Paint {
	const { id, title, description, style, count, animated, unpublished } = paint;

	return {
		ref: createRef(provider.id, id),
		provider: provider.id,
		id,
		title,
		...(description && { description }),
		style,
		...(count !== undefined && { count }),
		...(animated !== undefined && { animated }),
		...(unpublished && { unpublished })
	};
}

async function attempt<T>(label: string, task: Promise<T>): Promise<T | null> {
	try {
		return await task;
	} catch (err) {
		log.debug('Cosmetics', `${label} is not available`, err);
		return null;
	}
}

function getSource(
	provider: ProviderDefinition,
	locale: string,
	options?: CacheOptions
): Promise<CatalogSource> {
	return cachedSource(
		provider,
		`catalog:${cacheScope(provider, locale)}`,
		profiles.globals,
		async () => {
			const source = await provider.catalog(locale);

			if (!source.badges.length && !source.paints?.length) {
				throw new ProviderError(provider.name, 502);
			}

			return source;
		},
		options
	);
}

export function getProviderInfo(provider: ProviderDefinition): ProviderInfo {
	return {
		id: provider.id,
		name: provider.name,
		website: provider.website,
		logo: provider.logo ?? null,
		order: provider.order ?? null,
		slots: provider.slots ?? DEFAULT_SLOTS
	};
}

interface CatalogView {
	catalog: ProviderCatalog;
	badges: Map<string, Badge>;
	paints: Set<string>;
	/** `motionRevision` it was built at, or `null` once every image is known */
	revision: number | null;
}

// Refreshed sources get new views. The old ones can be collected with their source
const views = new WeakMap<CatalogSource, Map<string, CatalogView>>();

function catalogView(
	provider: ProviderDefinition,
	source: CatalogSource,
	locale: string
): CatalogView {
	const locales = views.get(source) ?? new Map<string, CatalogView>();
	const key = `${provider.id}:${locale}`;
	const existing = locales.get(key);
	if (existing && (existing.revision === null || existing.revision === motionRevision())) {
		return existing;
	}

	const revision = motionRevision();
	const info = getProviderInfo(provider);
	const catalog = {
		...info,
		logo: info.logo ?? source.badges[0]?.image ?? null,
		badges: source.badges.map((badge) => toBadge(provider, badge, locale)),
		paints: (source.paints ?? []).map((paint) => toPaint(provider, paint))
	};
	const view = {
		catalog,
		badges: new Map(catalog.badges.map((badge) => [badge.id, badge])),
		paints: new Set(catalog.paints.map((paint) => paint.id)),
		revision: [...catalog.badges, ...catalog.paints].some((item) => item.animated === undefined)
			? revision
			: null
	};
	locales.set(key, view);
	views.set(source, locales);
	return view;
}

export async function getProviderCatalog(
	provider: ProviderDefinition,
	locale = defaultLocale
): Promise<ProviderCatalog | null> {
	const source = await attempt(provider.name, getSource(provider, locale));
	return source ? catalogView(provider, source, locale).catalog : null;
}

export async function getCatalog(locale = defaultLocale): Promise<Catalog> {
	const catalogs = await Promise.all(
		providers.map((provider) => getProviderCatalog(provider, locale))
	);
	return { providers: catalogs.filter((catalog) => catalog !== null) };
}

export async function refreshCatalogs(options?: CacheOptions): Promise<void> {
	await Promise.all(
		providers.flatMap((provider) =>
			(provider.localized ? supportedLocales : [defaultLocale]).map((locale) =>
				attempt(provider.name, getSource(provider, locale, options))
			)
		)
	);
}

interface Wardrobe {
	owned: CosmeticRef[];
	active: CosmeticRef[];
	badges: Badge[];
	paints: Paint[];
	titles: Record<CosmeticRef, string>;
	failed: boolean;
}

function onePerSlot(badges: Badge[]): Badge[] {
	return [...new Map(badges.map((badge) => [slotKey(badge), badge])).values()];
}

async function getGlobalWardrobe(
	provider: ProviderDefinition,
	user: UserIdentity,
	{ maxAge, locale = defaultLocale, deferMotion }: LookOptions
): Promise<{ wardrobe: Wardrobe; wearing: Badge[]; globals: Badge[] }> {
	const [source, remote] = await Promise.all([
		attempt(provider.name, getSource(provider, locale)),
		provider.user
			? attempt(
					`${provider.name} for ${user.login}`,
					cachedSource(
						provider,
						`user:${cacheScope(provider, locale)}:${user.id}`,
						profiles.user,
						() => provider.user!(user, locale),
						{ maxAge }
					)
				)
			: null
	]);

	const known = source?.users?.[user.id];

	const view = source && catalogView(provider, source, locale);

	const personal = [...(remote?.extraBadges ?? []), ...(known?.badges ?? [])]
		.filter((badge) => !view?.badges.has(badge.id))
		.map((badge) => ({ ...badge, title: badge.title.replace('{user}', user.name) }));
	await readNow(personal, provider.detectMotion, deferMotion);
	const extraBadges = personal.map((badge) => toBadge(provider, badge, locale));
	const extraPaints = (remote?.extraPaints ?? [])
		.filter((paint) => !view?.paints.has(paint.id))
		.map((paint) => toPaint(provider, paint));

	const unlocked = new Set([
		...(remote?.badges ?? []),
		...(remote?.extraBadges ?? []).map((badge) => badge.id),
		...(source?.badges ?? []).flatMap((badge) =>
			badge.users?.includes(user.id) ? badge.id : []
		)
	]);
	const ownedBadges = [...extraBadges];
	for (const badge of view?.badges.values() ?? []) {
		if (unlocked.has(badge.id)) ownedBadges.push(badge);
	}

	const ownedPaints = [
		...extraPaints.map((paint) => paint.ref),
		...(remote?.paints ?? [])
			.filter((id) => view?.paints.has(id))
			.map((id) => createRef(provider.id, id))
	];

	const activeIds = remote?.activeBadges ?? known?.active;
	const wearing = activeIds
		? ownedBadges.filter((badge) => activeIds.includes(badge.id))
		: ownedBadges.toReversed();

	const activePaint = remote?.activePaint ? createRef(provider.id, remote.activePaint) : null;

	return {
		globals: ownedBadges,
		wearing: onePerSlot(wearing),
		wardrobe: {
			owned: [...ownedBadges.map((badge) => badge.ref), ...ownedPaints],
			active: activePaint && ownedPaints.includes(activePaint) ? [activePaint] : [],
			badges: extraBadges,
			paints: extraPaints,
			titles: Object.fromEntries(
				Object.entries(known?.titles ?? {}).map(([id, title]) => [
					createRef(provider.id, id),
					title
				])
			),
			failed: !!provider.user && !remote
		}
	};
}

const getChannelSource = (
	provider: ProviderDefinition,
	channel: UserIdentity,
	{ maxAge, locale = defaultLocale }: LookOptions
) =>
	provider.channel
		? attempt(
				`${provider.name} in ${channel.login}`,
				cachedSource(
					provider,
					`channel:${cacheScope(provider, locale)}:${channel.id}`,
					profiles.user,
					() => provider.channel!(channel, locale),
					{ maxAge }
				)
			)
		: null;

async function getWardrobe(
	provider: ProviderDefinition,
	user: UserIdentity,
	channel: UserIdentity | null,
	options: LookOptions
): Promise<Wardrobe> {
	const { maxAge, locale = defaultLocale } = options;

	const [{ wardrobe, wearing, globals }, local, listed] = await Promise.all([
		getGlobalWardrobe(provider, user, options),
		provider.channelUser && channel
			? attempt(
					`${provider.name} for ${user.login} in ${channel.login}`,
					cachedSource(
						provider,
						`member:${cacheScope(provider, locale)}:${channel.id}:${user.id}`,
						profiles.user,
						() => provider.channelUser!(channel, user, locale),
						{ maxAge }
					)
				)
			: null,
		channel ? getChannelSource(provider, channel, options) : null
	]);

	if (!local || !channel) {
		return { ...wardrobe, active: [...wearing.map((badge) => badge.ref), ...wardrobe.active] };
	}

	const listedIds = new Set(listed?.badges?.map((badge) => badge.id));
	const badges = local.badges.map((badge) => toBadge(provider, badge, locale, channel));
	const worn = badges.filter((badge) => local.active.includes(badge.id));
	const everywhere = local.complete
		? globals.filter((badge) => local.active.includes(badge.id))
		: wearing;

	const { activePaint } = local;
	const paints =
		activePaint === undefined
			? wardrobe.active
			: wardrobe.owned.filter((ref) => ref === createRef(provider.id, activePaint ?? ''));

	return {
		...wardrobe,
		owned: [...wardrobe.owned, ...badges.map((badge) => badge.ref)],
		active: [...onePerSlot([...everywhere, ...worn]).map((badge) => badge.ref), ...paints],
		badges: [...wardrobe.badges, ...badges.filter((badge) => !listedIds.has(badge.id))]
	};
}

export async function getUserCosmetics(
	user: UserIdentity,
	channel: UserIdentity | null = null,
	options: LookOptions = {}
): Promise<UserCosmetics> {
	const wardrobes = await Promise.all(
		providers.map((provider) => getWardrobe(provider, user, channel, options))
	);

	return {
		user,
		owned: wardrobes.flatMap((wardrobe) => wardrobe.owned),
		active: wardrobes.flatMap((wardrobe) => wardrobe.active),
		badges: wardrobes.flatMap((wardrobe) => wardrobe.badges),
		paints: wardrobes.flatMap((wardrobe) => wardrobe.paints),
		titles: Object.assign({}, ...wardrobes.map((wardrobe) => wardrobe.titles)),
		failed: providers.flatMap((provider, i) => (wardrobes[i].failed ? provider.id : []))
	};
}

export async function getChannelCosmetics(
	channel: UserIdentity,
	options: LookOptions = {}
): Promise<ChannelCosmetics> {
	const { locale = defaultLocale } = options;
	const sources = await Promise.all(
		providers.map((provider) => getChannelSource(provider, channel, options))
	);

	return {
		channel,
		badges: providers.flatMap((provider, i) =>
			(sources[i]?.badges ?? []).map((badge) => toBadge(provider, badge, locale, channel))
		),
		overrides: Object.assign(
			{},
			...providers.map((provider, i) =>
				Object.fromEntries(
					Object.entries(sources[i]?.overrides ?? {}).map(([ref, override]) => [
						ref,
						{ ...override, provider: provider.id }
					])
				)
			)
		)
	};
}
