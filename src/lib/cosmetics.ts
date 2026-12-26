import type {
	ChannelCosmetics,
	BadgeOverride,
	ProviderInfo,
	PaintMotion,
	CosmeticRef,
	PaintStyle,
	Badge,
	Paint
} from '#lib/types/cosmetics.ts';

import { checkOpacity } from '#lib/tools/opaque-images.ts';

export const DEFAULT_COLOR = '#FFFFFF';
export const DEFAULT_NAME = 'UserName';
export const MAX_NAME_LENGTH = 25;

/** Colors a Twitch user can choose without Turbo or Prime */
export const twitchColors = [
	'#FF0000',
	'#0000FF',
	'#008000',
	'#B22222',
	'#FF7F50',
	'#9ACD32',
	'#FF4500',
	'#2E8B57',
	'#DAA520',
	'#D2691E',
	'#5F9EA0',
	'#1E90FF',
	'#FF69B4',
	'#8A2BE2',
	'#00FF7F'
];

export const createRef = (provider: string, id: string, channelId?: string): CosmeticRef =>
	channelId ? `${provider}:${id}@${channelId}` : `${provider}:${id}`;

export const withoutChannel = (ref: CosmeticRef): CosmeticRef => ref.replace(/@\d+$/, '');

export const slotKey = (badge: Pick<Badge, 'provider' | 'slot'>): string =>
	`${badge.provider}/${badge.slot}`;

/** Sorts by provider and slot. Slots that a provider did not declare go after its other ones */
export function bySlot(providers: Pick<ProviderInfo, 'id' | 'slots'>[]) {
	const position = (list: string[], value: string): number =>
		list.includes(value) ? list.indexOf(value) : list.length;
	const ids = providers.map(({ id }) => id);

	return (a: Pick<Badge, 'provider' | 'slot'>, b: Pick<Badge, 'provider' | 'slot'>): number => {
		if (a.provider !== b.provider) return position(ids, a.provider) - position(ids, b.provider);

		const slots = providers.find(({ id }) => id === a.provider)?.slots ?? [];
		return (
			position(slots, a.slot) - position(slots, b.slot) || a.slot.localeCompare(b.slot, 'en')
		);
	};
}

export const cleanName = (value: string): string =>
	value.replace(/\W/g, '').slice(0, MAX_NAME_LENGTH);

export function parseColor(value: string | null | undefined): string | null {
	const match = value?.trim().match(/^#?([\da-f]{3}|[\da-f]{6})$/i);
	if (!match) return null;

	const hex = match[1].length === 3 ? match[1].replace(/./g, '$&$&') : match[1];
	return `#${hex.toUpperCase()}`;
}

export const rgbChannels = (hex: string): number[] =>
	[1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

/** https://www.w3.org/TR/WCAG22/#dfn-relative-luminance */
function luminance(channels: number[]): number {
	const [red, green, blue] = channels.map((value) => {
		const ratio = value / 255;
		return ratio <= 0.04045 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function readableColor(color: string, background: string, contrast = 3): string {
	const behind = luminance(rgbChannels(background));
	const target = behind > 0.18 ? 0 : 255;
	let channels = rgbChannels(color);

	for (let step = 0; step < 20; step++) {
		const [light, dark] = [luminance(channels), behind].sort((a, b) => b - a);
		if ((light + 0.05) / (dark + 0.05) >= contrast) break;
		channels = channels.map((value) => Math.round(value + (target - value) * 0.1));
	}

	const hex = channels.map((value) => value.toString(16).padStart(2, '0')).join('');
	return `#${hex.toUpperCase()}`;
}

export function findOverride(
	badge: Badge,
	channel: ChannelCosmetics | null | undefined
): BadgeOverride | null {
	return channel?.overrides[withoutChannel(badge.ref)] ?? null;
}

export function applyOverride(badge: Badge, override: BadgeOverride | null): Badge {
	return override ? { ...badge, image: override.image, color: override.color } : badge;
}

export const outlineId = (color: string): string => `outline-${color.replace(/\W/g, '')}`;

/** FNV-1a, so equal motions share one `@keyframes` */
function hash(value: string): string {
	let result = 0x811c9dc5;
	for (let i = 0; i < value.length; i++) {
		result = Math.imul(result ^ value.charCodeAt(i), 0x01000193);
	}
	return (result >>> 0).toString(36);
}

export const motionName = ({ frames }: PaintMotion): string =>
	`paint-motion-${hash(JSON.stringify(frames))}`;

const isSafeCss = (value: string): boolean => /^[\w\s%.,()+-]*$/.test(value);

/** `@keyframes` rules for the motions of `styles`. Values are checked, they end up in `<style>` */
export function motionKeyframes(styles: PaintStyle[]): string {
	const rules = new Map<string, string>();
	for (const { motion } of styles) {
		if (!motion?.frames.every(({ position }) => isSafeCss(position))) continue;
		const frames = motion.frames
			.filter(({ offset }) => Number.isFinite(offset))
			.map(
				({ offset, position }) =>
					`${+(offset * 100).toFixed(3)}%{background-position:${position}}`
			);
		rules.set(motionName(motion), frames.join(''));
	}
	return [...rules].map(([name, frames]) => `@keyframes ${name}{${frames}}`).join('');
}

/** The user's color, or none once Firefox knows that the paint's only image hides it */
function baseColor({ image, layout }: PaintStyle, color: string): string {
	const url = image.match(/^url\("([^"]+)"\)$/)?.[1];
	const fills = !layout || layout.repeat === 'repeat' || layout.size === 'cover';
	if (!url || !fills) return color;

	const variable = `--opaque-${hash(url)}`;
	checkOpacity(url, variable);
	return `var(${variable}, ${color})`;
}

export function paintCss(paint: Paint | null, color: string): string {
	const base = paint ? baseColor(paint.style, color) : color;
	const rules = [`--user-color: ${color}`, `background-color: ${base}`];
	if (!paint) return rules.join('; ');

	const { image, filter, opacity, repeat, motion, outline, layout } = paint.style;
	const filters = [outline && `url(#${outlineId(outline)})`, filter].filter(Boolean);

	if (image) rules.push(`background-image: ${image}`);
	if (layout) {
		rules.push(`background-position: ${layout.position}`, `background-size: ${layout.size}`);
		rules.push(`background-repeat: ${layout.repeat}`);
	}
	if (filters.length) rules.push(`filter: ${filters.join(' ')}`);
	if (opacity !== null) rules.push(`opacity: ${opacity}`);
	if (repeat === 'x') {
		rules.push('background-size: auto 100%', 'background-position: 0 0');
		rules.push('background-repeat: repeat-x');
	}
	// The paint's own look
	if (motion && isSafeCss(motion.easing)) {
		rules.push(
			`animation: ${motionName(motion)} ${motion.duration}ms ${motion.easing} infinite !important`
		);
	}

	return rules.join('; ');
}
