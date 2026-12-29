import type {
	CustomLayerRepeat,
	CustomPaintDesign,
	CustomPaintShadow,
	CustomPaintLayer,
	CustomCosmetics,
	CustomLayerType,
	CustomBadge,
	CustomPaint,
	PaintStyle,
	Badge,
	Paint
} from '#lib/types/cosmetics.ts';

import { createRef } from '#lib/cosmetics.ts';

export const CUSTOM_PROVIDER = 'custom';
export const DEFAULT_CUSTOM_TITLE = 'Custom';
export const MAX_CUSTOM = 10;
export const MAX_LAYERS = 5;
export const MAX_STOPS = 12;
export const MAX_SHADOWS = 5;
export const MAX_TITLE_LENGTH = 32;
export const MAX_DESCRIPTION_LENGTH = 160;
export const MAX_URL_LENGTH = 500;
export const MAX_UPLOAD_MB = 15;

export const uploadKinds = ['badge', 'paint'] as const;
export type UploadKind = (typeof uploadKinds)[number];

export const layerTypes: CustomLayerType[] = [
	'LINEAR_GRADIENT',
	'RADIAL_GRADIENT',
	'CONIC_GRADIENT',
	'URL'
];
export const layerRepeats: CustomLayerRepeat[] = [
	'no-repeat',
	'repeat',
	'repeat-x',
	'repeat-y',
	'round',
	'space'
];

/** The biggest size of Twitch */
export const BADGE_SIZE = 72;
const TEXTURE_SIZE = 256;

export const BADGE_BLUR = 20;
export const PAINT_BLUR = 10;

type Data = Record<string, unknown>;

const isData = (value: unknown): value is Data =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

export const emptyCustom = (): CustomCosmetics => ({ badges: [], paints: [] });

export const createCustomId = (): string =>
	Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) =>
		byte.toString(16).padStart(2, '0')
	).join('');

const isId = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,32}$/.test(value);

export function cleanText(value: unknown, maxLength: number): string {
	if (typeof value !== 'string') return '';
	return value
		.replace(/\p{Cc}/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, maxLength);
}

export function parseImageUrl(value: unknown): string | null {
	if (typeof value !== 'string' || value.trim().length > MAX_URL_LENGTH) return null;

	try {
		const url = new URL(value.trim());
		const web = url.protocol === 'https:' || url.protocol === 'http:';
		if (!web || url.username || url.password || url.href.length > MAX_URL_LENGTH) return null;
		return url.href;
	} catch {
		return null;
	}
}

/** In the site that has the image, even if the configured one changed since then */
export const deletionLink = (image: string, key: string): string =>
	new URL(`/api/delete?key=${encodeURIComponent(key)}`, image).href;

/** Leaves out addresses inside the network of whoever is looking */
export function isPublic(value: string): boolean {
	const { protocol, hostname } = new URL(value);
	return (
		protocol === 'https:' &&
		/\.[a-z][a-z\d-]*$/.test(hostname) &&
		!/\.(?:local|localhost|internal|lan|home|arpa|test)$/.test(hostname)
	);
}

/** `default=1` sends the browser to the original when the proxy refuses it */
function proxied(url: string, size: number): string {
	const query = new URLSearchParams({
		url,
		n: '-1',
		w: `${size}`,
		h: `${size}`,
		fit: 'inside',
		output: 'webp',
		...(isPublic(url) && { default: '1' })
	});
	return `https://wsrv.nl/?${query}`;
}

/** For the server, because browsers have no fallback when the proxy refuses the image */
export function blurImage(image: string, amount: number): string {
	const url = new URL(image);
	// The original would not be blurred
	url.searchParams.delete('default');
	url.searchParams.set('blur', `${amount}`);
	return url.href;
}

export const blurStyle = (style: PaintStyle, amount: number): PaintStyle => ({
	...style,
	image: style.image.replace(
		/url\("([^"]+)"\)/g,
		(_, url: string) => `url("${blurImage(url, amount)}")`
	)
});

/** Blurs the painted name instead of the image, which works with any domain */
export const veilStyle = (style: PaintStyle): PaintStyle =>
	style.image.includes('url(')
		? { ...style, filter: [style.filter, 'blur(0.2em)'].filter(Boolean).join(' ') }
		: style;

export const toHexColor = (color: number): string => {
	const hex = (color >>> 0).toString(16).padStart(8, '0').toUpperCase();
	return hex.endsWith('FF') ? `#${hex.slice(0, 6)}` : `#${hex}`;
};

export const toPackedColor = (hex: string, alpha = 1): number =>
	(parseInt(hex.slice(1, 7), 16) << 8) | Math.round(Math.min(1, Math.max(0, alpha)) * 255);

export const colorAlpha = (color: number): number => (color & 0xff) / 255;

function toNumber(value: unknown): number | null {
	const number = typeof value === 'string' && value.trim() ? Number(value) : value;
	return typeof number === 'number' && Number.isFinite(number) ? number : null;
}

function clamp(value: unknown, min: number, max: number, fallback: number, digits = 3): number {
	const number = toNumber(value);
	if (number === null) return fallback;

	const precision = 10 ** digits;
	return Math.round(Math.min(max, Math.max(min, number)) * precision) / precision;
}

function readColor(value: unknown): number | null {
	const number = toNumber(value);
	return number !== null && Number.isInteger(number) && number >= -(2 ** 31) && number < 2 ** 32
		? number | 0
		: null;
}

function readPair(value: unknown, min: number, max: number, fallback: number): [number, number] {
	const [x, y] = Array.isArray(value) && value.length === 2 ? value : [];
	return [clamp(x, min, max, fallback), clamp(y, min, max, fallback)];
}

function readLayer(value: unknown): CustomPaintLayer | null {
	if (!isData(value)) return null;

	const type = String(value.function).toUpperCase().replace('-', '_') as CustomLayerType;
	if (!layerTypes.includes(type)) return null;

	const repeat = String(value.canvas_repeat) as CustomLayerRepeat;
	const stops = Array.isArray(value.stops) ? value.stops.slice(0, MAX_STOPS) : [];

	return {
		function: type,
		canvas_repeat: layerRepeats.includes(repeat) ? repeat : 'no-repeat',
		size: readPair(value.size, 0.01, 10, 1),
		at: readPair(value.at, -2, 2, 0),
		repeat: value.repeat === true,
		angle: Math.round(clamp(value.angle, -360, 360, 90)),
		shape: String(value.shape).toLowerCase() === 'ellipse' ? 'ellipse' : 'circle',
		image_url: type === 'URL' ? (parseImageUrl(value.image_url) ?? '') : '',
		stops: stops.flatMap((stop) => {
			const color = isData(stop) ? readColor(stop.color) : null;
			return color === null ? [] : [{ at: clamp(stop.at, 0, 1, 0), color }];
		})
	};
}

function readShadow(value: unknown): CustomPaintShadow | null {
	if (!isData(value)) return null;
	const color = readColor(value.color);
	if (color === null) return null;

	return {
		x_offset: clamp(value.x_offset, -20, 20, 0, 2),
		y_offset: clamp(value.y_offset, -20, 20, 0, 2),
		radius: clamp(value.radius, 0, 20, 0, 2),
		color
	};
}

export function readDesign(value: unknown): CustomPaintDesign {
	const data = isData(value) ? value : {};
	const list = (items: unknown, max: number) => (Array.isArray(items) ? items.slice(0, max) : []);

	return {
		color: readColor(data.color),
		gradients: list(data.gradients, MAX_LAYERS).flatMap((layer) => readLayer(layer) ?? []),
		shadows: list(data.shadows, MAX_SHADOWS).flatMap((shadow) => readShadow(shadow) ?? [])
	};
}

function readCustomBadge(value: unknown): CustomBadge | null {
	if (!isData(value) || !isId(value.id)) return null;

	const url = parseImageUrl(value.url);
	if (!url) return null;

	return {
		id: value.id,
		title: cleanText(value.title, MAX_TITLE_LENGTH),
		description: cleanText(value.description, MAX_DESCRIPTION_LENGTH),
		url
	};
}

function readCustomPaint(value: unknown): CustomPaint | null {
	if (!isData(value) || !isId(value.id) || !isData(value.design)) return null;

	return {
		id: value.id,
		title: cleanText(value.title, MAX_TITLE_LENGTH),
		design: readDesign(value.design)
	};
}

function readList<T extends { id: string }>(
	value: unknown,
	read: (item: unknown) => T | null
): T[] | null {
	if (value === undefined) return [];
	if (!Array.isArray(value) || value.length > MAX_CUSTOM) return null;

	const items = value.map(read);
	if (!items.every((item) => item !== null)) return null;

	const ids = new Set(items.map((item) => item.id));
	return ids.size === items.length ? items : null;
}

/** Reject invalid or duplicate items in shares. `restoreCustom` skips them in local storage */
export function readCustom(value: unknown): CustomCosmetics | null {
	if (value === undefined || value === null) return emptyCustom();
	if (!isData(value)) return null;

	const badges = readList(value.badges, readCustomBadge);
	const paints = readList(value.paints, readCustomPaint);
	return badges && paints ? { badges, paints } : null;
}

export function restoreCustom(value: unknown): CustomCosmetics {
	const data = isData(value) ? value : {};
	const keep = <T extends { id: string }>(items: unknown, read: (item: unknown) => T | null) =>
		(Array.isArray(items) ? items : [])
			.flatMap((item) => read(item) ?? [])
			.filter((item, i, all) => all.findIndex(({ id }) => id === item.id) === i)
			.slice(0, MAX_CUSTOM);

	return {
		badges: keep(data.badges, readCustomBadge),
		paints: keep(data.paints, readCustomPaint)
	};
}

/** Keeps the custom items that `used` refers to, like the badges and the paint a look wears */
export function pickCustom(custom: CustomCosmetics, used: Iterable<string>): CustomCosmetics {
	const refs = new Set(used);
	const keep = ({ id }: { id: string }) => refs.has(createRef(CUSTOM_PROVIDER, id));

	return { badges: custom.badges.filter(keep), paints: custom.paints.filter(keep) };
}

export const customImages = ({ badges, paints }: CustomCosmetics): string[] => [
	...badges.map(({ url }) => url),
	...paints.flatMap(({ design }) => design.gradients.map(({ image_url }) => image_url))
];

export const badgeImage = (url: string): string => proxied(url, BADGE_SIZE);

export const textureImage = (url: string): string => proxied(url, TEXTURE_SIZE);

export const toCustomBadge = ({ id, title, description, url }: CustomBadge): Badge => ({
	ref: createRef(CUSTOM_PROVIDER, id),
	provider: CUSTOM_PROVIDER,
	id,
	title: title || DEFAULT_CUSTOM_TITLE,
	...(description && { description }),
	image: badgeImage(url),
	slot: id
});

export const toCustomPaint = ({ id, title, design }: CustomPaint): Paint => ({
	ref: createRef(CUSTOM_PROVIDER, id),
	provider: CUSTOM_PROVIDER,
	id,
	title: title || DEFAULT_CUSTOM_TITLE,
	style: designStyle(design)
});

const percent = (ratio: number): string => `${Math.round(ratio * 10000) / 100}%`;

/** Follows `createGradientFromPaint` of the 7TV extension */
function layerImage(layer: CustomPaintLayer): string | null {
	if (layer.function === 'URL') {
		return layer.image_url ? `url("${textureImage(layer.image_url)}")` : null;
	}

	const stops = layer.stops.map(({ at, color }) => `${toHexColor(color)} ${percent(at)}`);
	if (stops.length === 0) return null;
	if (stops.length === 1) stops.push(stops[0]);

	const prefix = layer.repeat ? 'repeating-' : '';
	switch (layer.function) {
		case 'LINEAR_GRADIENT':
			return `${prefix}linear-gradient(${layer.angle}deg, ${stops.join(', ')})`;
		case 'RADIAL_GRADIENT':
			return `${prefix}radial-gradient(${layer.shape}, ${stops.join(', ')})`;
		case 'CONIC_GRADIENT':
			return `${prefix}conic-gradient(${stops.join(', ')})`;
	}
}

export function designStyle({ color, gradients, shadows }: CustomPaintDesign): PaintStyle {
	const layers = gradients.flatMap((layer) => {
		const image = layerImage(layer);
		return image
			? {
					image,
					position: `${percent(layer.at[0])} ${percent(layer.at[1])}`,
					size: `${percent(layer.size[0])} ${percent(layer.size[1])}`,
					repeat: layer.canvas_repeat
				}
			: [];
	});

	if (color !== null) {
		const solid = toHexColor(color);
		layers.push({
			image: `linear-gradient(${solid}, ${solid})`,
			position: '0% 0%',
			size: '100% 100%',
			repeat: 'repeat'
		});
	}

	const filter = shadows
		.map(
			({ x_offset, y_offset, radius, color: shade }) =>
				`drop-shadow(${toHexColor(shade)} ${x_offset}px ${y_offset}px ${radius}px)`
		)
		.join(' ');
	const list = (key: 'image' | 'position' | 'size' | 'repeat') =>
		layers.map((layer) => layer[key]).join(', ');

	return {
		image: list('image'),
		filter: filter || null,
		opacity: null,
		...(layers.some(({ size }) => size !== '100% 100%') && {
			layout: { position: list('position'), size: list('size'), repeat: list('repeat') }
		})
	};
}

export const createLayer = (
	type: CustomLayerType = 'LINEAR_GRADIENT',
	stops: CustomPaintLayer['stops'] = [
		{ at: 0, color: toPackedColor('#FF5F6D') },
		{ at: 1, color: toPackedColor('#FFC371') }
	]
): CustomPaintLayer => ({
	function: type,
	canvas_repeat: 'no-repeat',
	size: [1, 1],
	at: [0, 0],
	repeat: false,
	angle: 90,
	shape: 'circle',
	image_url: '',
	stops
});

export const createShadow = (): CustomPaintShadow => ({
	x_offset: 0,
	y_offset: 0,
	radius: 1,
	color: toPackedColor('#000000')
});

export const createDesign = (): CustomPaintDesign => ({
	color: null,
	gradients: [createLayer()],
	shadows: []
});

/** Accept both 7TV extension exports and the admin panel's older single-gradient format */
export function readPaintCode(code: string): { title: string; design: CustomPaintDesign } | null {
	let value: unknown;
	try {
		value = JSON.parse(code);
	} catch {
		return null;
	}
	if (!isData(value)) return null;

	const data = isData(value.data) ? value.data : value;
	const layered = Array.isArray(data.gradients) && data.gradients.length > 0;
	const gradients = !layered && typeof data.function === 'string' ? [data] : data.gradients;

	if (!Array.isArray(gradients) && !Array.isArray(data.shadows) && !('color' in data)) {
		return null;
	}

	return {
		title: cleanText(data.name, MAX_TITLE_LENGTH),
		design: readDesign({ ...data, gradients })
	};
}

export function writePaintCode({ id, title, design }: CustomPaint): string {
	const [first] = design.gradients;
	const legacy = first && {
		function: first.function === 'CONIC_GRADIENT' ? 'LINEAR_GRADIENT' : first.function,
		repeat: first.repeat,
		angle: first.angle,
		shape: first.shape,
		image_url: first.image_url,
		stops: first.stops
	};

	return JSON.stringify(
		{
			id,
			kind: 'PAINT',
			provider: '7TV',
			data: { name: title || DEFAULT_CUSTOM_TITLE, ...design, ...legacy }
		},
		null,
		2
	);
}
