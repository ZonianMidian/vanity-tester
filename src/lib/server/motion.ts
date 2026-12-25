import type { BadgeInput, PaintInput, MotionKind } from './providers/types';
import type { MotionUpdates, Badge, Paint } from '#lib/types/cosmetics.ts';
import type { CacheProfile } from './cache';

import { imageAnimated, motionResult, knownMotion } from './files';
import { revise, peek } from './cache';
import { log } from './logger';

/** Catalog, user and channel sources. User sources list unlocked IDs under the same names */
export interface MotionSource {
	badges?: (BadgeInput | string)[];
	paints?: (PaintInput | string)[];
	extraBadges?: BadgeInput[];
	extraPaints?: PaintInput[];
}

type Item = BadgeInput | PaintInput;

const itemsOf = (source: MotionSource): Item[] =>
	[
		...(source.badges ?? []),
		...(source.extraBadges ?? []),
		...(source.paints ?? []),
		...(source.extraPaints ?? [])
	].filter((item) => typeof item === 'object');

const imageUrls = (css: string): string[] => [
	...new Set(
		[...css.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^)]*?))\s*\)/gi)]
			.map(([, double, single, bare]) => double ?? single ?? bare)
			.filter(Boolean)
	)
];

const imagesOf = (item: Item): string[] =>
	'image' in item ? [item.image] : imageUrls(item.style.image);

const kindOf = (item: Item): MotionKind => ('image' in item ? 'badge' : 'paint');

const keyOf = (item: Item): string =>
	'image' in item ? item.image : JSON.stringify([item.style.image, !!item.style.motion]);

const combine = (motions: (boolean | undefined)[]): boolean | undefined =>
	motions.includes(true) ? true : motions.includes(undefined) ? undefined : false;

let revision = 0;

export function motionUpdates(
	...groups: ({ badges: Badge[]; paints?: Paint[] } | null)[]
): MotionUpdates {
	const updates: MotionUpdates = [];
	for (const group of groups) {
		if (!group) continue;
		for (const items of [group.badges, group.paints ?? []]) {
			for (const item of items) {
				if (item.animated !== undefined) continue;
				const results = imagesOf(item).map(motionResult);
				if (!results.some(Boolean)) continue;
				const result =
					results.length === 1 ? results[0]! : Promise.all(results).then(combine);
				updates.push([item, result]);
			}
		}
	}
	return updates;
}

/** Changes whenever a stored copy learns whether more of its items are animated */
export const motionRevision = (): number => revision;

/** Fills what is known without downloads. True when the images still have to be read */
function settle(
	item: Item,
	detect: readonly MotionKind[],
	previous?: Map<string, boolean>
): boolean {
	if (item.animated !== undefined) return false;
	if ('style' in item && item.style.motion) {
		item.animated = true;
		return false;
	}
	const images = imagesOf(item);
	if (!images.length) {
		item.animated = false;
		return false;
	}
	if (!detect.includes(kindOf(item))) return false;
	const read = combine(images.map(knownMotion));
	if (read !== undefined) {
		item.animated = read;
		return false;
	}
	const before = previous?.get(keyOf(item));
	if (before !== undefined) item.animated = before;
	return before === undefined;
}

async function complete(items: Item[], apply = false): Promise<Map<string, boolean>> {
	const found = new Map<string, boolean>();
	await Promise.all(
		items.map(async (item) => {
			const motion = combine(await Promise.all(imagesOf(item).map(imageAnimated)));
			if (motion === undefined) return;
			if (apply) item.animated = motion;
			else found.set(keyOf(item), motion);
		})
	);
	return found;
}

export function withMotion<T extends MotionSource>(
	key: string,
	profile: CacheProfile,
	fetcher: () => Promise<T>,
	detect: readonly MotionKind[] = []
): () => Promise<T> {
	return async () => {
		const [source, previous] = await Promise.all([
			fetcher(),
			peek<T>(key, profile).catch(() => null)
		]);

		const known = new Map<string, boolean>();
		for (const item of previous ? itemsOf(previous) : []) {
			if (item.animated !== undefined) known.set(keyOf(item), item.animated);
		}

		const pending = itemsOf(source).filter((item) => settle(item, detect, known));
		if (pending.length) {
			if (previous && key.startsWith('catalog:')) {
				await complete(pending, true);
				return source;
			}
			complete(pending)
				.then((found) =>
					revise<T>(key, profile, (value) => {
						let changed = false;
						for (const item of itemsOf(value)) {
							const motion = found.get(keyOf(item));
							if (motion === undefined || item.animated !== undefined) continue;
							item.animated = motion;
							changed = true;
						}
						if (changed) revision++;
						return changed;
					})
				)
				.catch((err: unknown) => log.warn('Motion', `Could not update "${key}"`, err));
		}

		return source;
	};
}

const ON_DEMAND_WAIT = 1500;

/**
 * For badges only worth reading when someone loads them, such as the thousands of personal badges
 * listed with a catalog. Waits for the files a moment, then leaves them to finish in the
 * background: what they say is remembered for the next load
 */
export async function readNow(
	items: Item[],
	detect: readonly MotionKind[] = [],
	defer = false
): Promise<void> {
	const pending = items.filter((item) => settle(item, detect));
	if (!pending.length) return;
	const reading = complete(pending, true);
	if (defer) return;
	let timer: ReturnType<typeof setTimeout> | undefined;
	await Promise.race([
		reading,
		new Promise((resolve) => (timer = setTimeout(resolve, ON_DEMAND_WAIT)))
	]).finally(() => clearTimeout(timer));
}
