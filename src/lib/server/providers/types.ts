import type { BadgeOverride, UserIdentity, PaintStyle } from '#lib/types/cosmetics.ts';

export interface BadgeInput {
	id: string;
	/** `{user}` expands to the wearer's name on personal badges */
	title: string;
	description?: string;
	image: string;
	slot?: string;
	color?: string;
	/** Defaults to `users.length`. Set to `null` if the owner list is incomplete */
	count?: number | null;
	/** Read from the image when omitted */
	animated?: boolean;
	/** Never released or retired, only the provider's staff has it */
	unpublished?: boolean;
}

export interface PaintInput {
	id: string;
	title: string;
	description?: string;
	style: PaintStyle;
	count?: number;
	/** Read from the motion and images of `style` when omitted */
	animated?: boolean;
	unpublished?: boolean;
}

export interface CatalogBadge extends BadgeInput {
	/** Twitch user IDs. Resolve logins with `findUsers` */
	users?: string[];
}

export interface KnownUser {
	/** Worn badge IDs. Defaults to the first owned badge in each slot */
	active?: string[];
	/** Personal badges outside the public catalog */
	badges?: BadgeInput[];
	/** Titles only this user's worn badges show, such as an edition number, by badge ID */
	titles?: Record<string, string>;
}

export interface CatalogSource {
	badges: CatalogBadge[];
	paints?: PaintInput[];
	/** User details from the global endpoint, keyed by Twitch ID */
	users?: Record<string, KnownUser>;
}

export interface UserSource {
	/** Unlocked badge and paint IDs from the catalog */
	badges?: string[];
	paints?: string[];
	/** Worn badge IDs. Defaults to the first owned badge in each slot */
	activeBadges?: string[];
	activePaint?: string | null;
	/** User cosmetics missing from the catalog */
	extraBadges?: BadgeInput[];
	extraPaints?: PaintInput[];
}

export interface ChannelSource {
	badges?: BadgeInput[];
	/** Replacement images keyed by badge reference (e.g. `twitch:vip/1`) */
	overrides?: Record<string, Omit<BadgeOverride, 'provider'>>;
}

export interface ChannelUserSource {
	/** Owned badges, including any missing from the channel list */
	badges: BadgeInput[];
	/** Worn badge IDs */
	active: string[];
	/** Omit to keep the global paint. Set to `null` for no paint in this channel */
	activePaint?: string | null;
	/** If true, `active` replaces the global selection. Otherwise it adds to it */
	complete?: boolean;
}

/** Cosmetic kinds whose animation can be read from their images */
export type MotionKind = 'badge' | 'paint';

export interface ProviderDefinition {
	id: string;
	name: string;
	website: string;
	/** Path under `static`. Defaults to the first badge image */
	logo?: string;
	/** List and chat order. Unordered providers come last and start collapsed */
	order?: number;
	/** Badge groups that can be worn at the same time, from left to right */
	slots?: string[];
	/** Cache responses separately per locale */
	localized?: boolean;
	/**
	 * Kinds whose source has no animation flag, so `animated` is read from the images. Undeclared
	 * kinds must set `animated` themselves, otherwise it stays unknown
	 */
	detectMotion?: MotionKind[];

	/** Global cosmetics and their owners, where available */
	catalog(locale: string): Promise<CatalogSource>;
	user?(user: UserIdentity, locale: string): Promise<UserSource>;
	channel?(channel: UserIdentity, locale: string): Promise<ChannelSource>;
	channelUser?(
		channel: UserIdentity,
		user: UserIdentity,
		locale: string
	): Promise<ChannelUserSource>;
}

export const defineProvider = (definition: ProviderDefinition): ProviderDefinition => definition;
