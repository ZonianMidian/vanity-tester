/** `provider:id` for global cosmetics, `provider:id@channelId` for channel badges */
export type CosmeticRef = string;

export interface Badge {
	ref: CosmeticRef;
	provider: string;
	id: string;
	title: string;
	description?: string;
	image: string;
	slot: string;
	color?: string;
	channel?: string;
	/** Owner count, omitted when unknown */
	count?: number;
	/** Omitted when the image can't be read */
	animated?: boolean;
	/** Never released or retired, only the provider's staff has it */
	unpublished?: boolean;
}

export interface PaintMotion {
	/** ms per loop, repeated forever */
	duration: number;
	easing: string;
	/** `background-position` at each offset, from 0 to 1 */
	frames: { offset: number; position: string }[];
}

export interface PaintStyle {
	image: string;
	filter: string | null;
	opacity: number | null;
	repeat?: 'x';
	motion?: PaintMotion;
	outline?: string;
	/** CSS lists with one value per layer of `image` */
	layout?: { position: string; size: string; repeat: string };
}

export interface Paint {
	ref: CosmeticRef;
	provider: string;
	id: string;
	title: string;
	description?: string;
	style: PaintStyle;
	count?: number;
	/** Moving backgrounds or animated images. Omitted when unknown */
	animated?: boolean;
	unpublished?: boolean;
}

export type MotionUpdates = [Badge | Paint, Promise<boolean | undefined>][];

export interface ProviderInfo {
	id: string;
	name: string;
	website: string;
	logo: string | null;
	/** Unordered providers sort last, by name */
	order: number | null;
	/** Badge slots from left to right */
	slots: string[];
}

export interface ProviderCatalog extends ProviderInfo {
	badges: Badge[];
	paints: Paint[];
}

/** Providers in display order */
export interface Catalog {
	providers: ProviderCatalog[];
}

export interface UserIdentity {
	id: string;
	login: string;
	name: string;
	color: string | null;
	avatar: string | null;
}

export type UserReference = Pick<UserIdentity, 'id' | 'login' | 'name'>;

export interface BadgeOverride {
	provider: string;
	image: string;
	color?: string;
}

export interface ChannelCosmetics {
	channel: UserIdentity;
	badges: Badge[];
	overrides: Record<CosmeticRef, BadgeOverride>;
}

export interface UserCosmetics {
	user: UserIdentity;
	owned: CosmeticRef[];
	active: CosmeticRef[];
	badges: Badge[];
	paints: Paint[];
	/** Titles of the badges that show something else when this user wears them */
	titles?: Record<CosmeticRef, string>;
	/** Providers that could not be checked for this user */
	failed: string[];
}

export interface CustomBadge {
	id: string;
	title: string;
	description: string;
	url: string;
}

export type CustomLayerType = 'LINEAR_GRADIENT' | 'RADIAL_GRADIENT' | 'CONIC_GRADIENT' | 'URL';

export type CustomLayerRepeat =
	'no-repeat' | 'repeat' | 'repeat-x' | 'repeat-y' | 'round' | 'space';

/** 7TV packs RGBA into a 32-bit integer */
export interface CustomPaintLayer {
	function: CustomLayerType;
	canvas_repeat: CustomLayerRepeat;
	size: [number, number];
	at: [number, number];
	repeat: boolean;
	angle: number;
	shape: 'circle' | 'ellipse';
	image_url: string;
	stops: { at: number; color: number }[];
}

export interface CustomPaintShadow {
	x_offset: number;
	y_offset: number;
	radius: number;
	color: number;
}

/** Matches the 7TV extension's paint import and export format */
export interface CustomPaintDesign {
	color: number | null;
	gradients: CustomPaintLayer[];
	shadows: CustomPaintShadow[];
}

export interface CustomPaint {
	id: string;
	title: string;
	design: CustomPaintDesign;
}

export interface CustomCosmetics {
	badges: CustomBadge[];
	paints: CustomPaint[];
}

/** Snapshot stored behind a short link. It keeps working if a provider goes away */
export interface SharedLook {
	id: string;
	name: string;
	user: UserReference | null;
	channel: UserReference | null;
	color: string;
	badges: Badge[];
	paint: Paint | null;
	overrides: boolean;
	/** Includes unworn custom cosmetics */
	custom: CustomCosmetics;
	createdAt: string;
}

/** What the browser sends to create a short link. The server resolves the references */
export interface ShareRequest {
	name: string;
	/** Login, or ID like in `id:475748597` */
	user: string | null;
	channel: string | null;
	color: string;
	badges: CosmeticRef[];
	paint: CosmeticRef | null;
	overrides: boolean;
	custom: CustomCosmetics;
}
