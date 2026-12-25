import type { PaintMotion, PaintStyle } from '#lib/types/cosmetics.ts';
import type { PaintInput } from '../types';

import {
	type Declarations,
	classDeclarations,
	type Stylesheet,
	parseStylesheet,
	simpleClasses,
	splitTopLevel,
	resolveVars,
	isSafeValue
} from '#lib/server/css.ts';
import { ProviderError, requestOk } from '#lib/server/http.ts';
import { shared } from '#lib/server/cache.ts';

/**
 * Username effects have no API. They are read from the extension's source, so new effects show up
 * without changes here
 */
const REPOSITORY = 'https://raw.githubusercontent.com/night/BetterTTV/master/src';
const STYLES = `${REPOSITORY}/common/styles/UsernameEffects.module.css`;
const FILTERS = `${REPOSITORY}/common/utils/username-effect-filters.jsx`;
const CONSTANTS = `${REPOSITORY}/constants.js`;

const NAME = 'BetterTTV';

/** Pro tier that unlocks each effect. Missing ones need an annual plan, which BetterTTV doesn't share */
const UNLOCK_TIERS: Record<string, number> = {
	flare: 0,
	peach: 2,
	glacier: 3,
	arcane: 4,
	phoenix: 5,
	intergalactic: 6,
	crimson: 7,
	abyss: 8,
	supernova: 9,
	evergreen: 10,
	sakura: 11,
	midas: 12,
	glow: 120
};

async function download(url: string): Promise<string> {
	const response = await requestOk(NAME, url);
	return response.text();
}

/** Values of `export const UsernameEffects = {...}`, the effects a user can pick */
function effectIds(source: string): string[] {
	const list = source.match(/\bUsernameEffects\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
	return [...list.matchAll(/:\s*['"]([\w-]+)['"]/g)].map(([, id]) => id);
}

/** `'filter-id': '#color'` pairs of the outline filters */
function outlineColors(source: string): Map<string, string> {
	const pairs = source.matchAll(/['"]([\w-]+)['"]\s*:\s*['"](#[\da-f]{3,8})['"]/gi);
	return new Map([...pairs].map(([, id, color]) => [id, color]));
}

/** Asset paths are relative to `src`, as the extension's bundler resolves them */
const assetUrl = (path: string): string | null =>
	/^[\w-]+(\/[\w.-]+)*$/.test(path) && !path.includes('..') ? `${REPOSITORY}/${path}` : null;

function backgroundImage(value: string): string | null {
	let valid = true;
	const image = value.replace(/url\(\s*['"]?([^'")]*)['"]?\s*\)/g, (_, path: string) => {
		const url = /^https:\/\/[^\s"]+$/.test(path) ? path : assetUrl(path);
		if (!url) valid = false;
		return `url("${url}")`;
	});
	return valid ? image : null;
}

const toDropShadows = (shadows: string): string =>
	splitTopLevel(shadows, ',')
		.map((shadow) => `drop-shadow(${shadow})`)
		.join(' ');

const TIME = /^(-?[\d.]+)(m?s)$/;
const EASING =
	/^(linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|(cubic-bezier|steps)\([\d.,\s-]+\))$/;

/** Endless `background-position` animations, the only kind the effects use */
function motion(animation: string, sheet: Stylesheet, vars: Declarations): PaintMotion | null {
	const tokens: string[] = animation.match(/[\w-]+\([^)]*\)|\S+/g) ?? [];
	const name = tokens.find((token) => sheet.keyframes.has(token));
	if (!name || !tokens.includes('infinite')) return null;

	const time = tokens.map((token) => token.match(TIME)).find(Boolean);
	const duration = time ? Number(time[1]) * (time[2] === 's' ? 1000 : 1) : 0;
	if (!(duration > 0)) return null;

	const frames = sheet.keyframes.get(name)!.flatMap(({ offsets, declarations }) => {
		const value = declarations.get('background-position');
		const position = value && resolveVars(value, vars);
		return position ? offsets.map((offset) => ({ offset, position })) : [];
	});
	if (frames.length < 2) return null;

	return {
		duration,
		easing: tokens.find((token) => EASING.test(token)) ?? 'ease',
		frames: frames.sort((a, b) => a.offset - b.offset)
	};
}

function effectStyle(
	sheet: Stylesheet,
	name: string,
	outlines: Map<string, string>
): PaintStyle | null {
	const declarations = classDeclarations(sheet, name);
	const read = (property: string): string | null => {
		const value = declarations.get(property);
		const resolved = value && resolveVars(value, declarations);
		return resolved && isSafeValue(resolved)
			? resolved.replace(/\bcurrentColor\b/gi, 'var(--user-color)')
			: null;
	};

	const image = read('background-image');
	const background = image && backgroundImage(image);
	const shadow = read('text-shadow');
	let outline: string | undefined;
	const filters = splitTopLevel(read('filter') ?? '', ' ').filter((filter) => {
		const id = filter.match(/^url\(\s*['"]?#([\w-]+)['"]?\s*\)$/)?.[1];
		if (!id) return filter !== 'none';
		outline ??= outlines.get(id);
		return false;
	});
	if (shadow && shadow !== 'none') filters.push(toDropShadows(shadow));
	if (!background && !filters.length && !outline) return null;

	const position = read('background-position');
	const size = read('background-size');
	const repeat = read('background-repeat');
	const animation = read('animation');
	const moving = animation && motion(animation, sheet, declarations);

	return {
		image: background ?? '',
		filter: filters.join(' ') || null,
		opacity: null,
		...((position || size || repeat) && {
			layout: {
				position: position ?? '0% 0%',
				size: size ?? 'auto',
				repeat: repeat ?? 'repeat'
			}
		}),
		...(moving && { motion: moving }),
		...(outline && { outline })
	};
}

const title = (name: string): string =>
	name
		.split(/[-_]/)
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ');

async function readEffects(): Promise<PaintInput[]> {
	const [styles, filters, constants] = await Promise.all(
		[STYLES, FILTERS, CONSTANTS].map(download)
	);
	const sheet = parseStylesheet(styles);
	const outlines = outlineColors(filters);
	const classes = simpleClasses(sheet);
	const ids = effectIds(constants).filter((id) => classes.includes(id));

	const effects = ids.flatMap((id): PaintInput[] => {
		const style = effectStyle(sheet, id, outlines);
		return style ? [{ id, title: title(id), style }] : [];
	});
	if (!effects.length) throw new ProviderError(NAME, 502);
	return effects;
}

export const effects = shared('bttv:effects', readEffects);

/** Effects unlocked by a Pro tier and every tier below it */
export const unlockedEffects = (all: PaintInput[], tier: number): string[] =>
	all.flatMap(({ id }) =>
		UNLOCK_TIERS[id] !== undefined && tier >= UNLOCK_TIERS[id] ? [id] : []
	);
