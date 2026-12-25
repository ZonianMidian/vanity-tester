import type { CatalogSource, MotionKind } from './providers/types';

import { afterEach, expect, it, vi } from 'vitest';
import { profiles, cached, peek } from './cache';
import { withMotion, readNow } from './motion';

vi.mock('./redis', () => ({ getRedis: () => null }));
vi.mock('./logger', () => ({
	log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));

afterEach(() => vi.unstubAllGlobals());

const webp = (animated: boolean) => {
	const bytes = Buffer.alloc(21);
	bytes.write('RIFFxxxxWEBPVP8X');
	bytes[20] = animated ? 2 : 0;
	return bytes;
};

const image = (name: string) => `https://cdn.example.com/${name}.webp`;
const badge = (id: string, animated?: boolean) => ({ id, title: id, image: image(id), animated });
const paint = {
	id: 'p',
	title: 'P',
	style: { image: 'linear-gradient(red, blue)', filter: null, opacity: null }
};

const detect: MotionKind[] = ['badge', 'paint'];

const load = (
	key: string,
	source: () => CatalogSource,
	maxAge?: number,
	kinds: MotionKind[] = detect
) => {
	const fetcher = withMotion(key, profiles.globals, async () => source(), kinds);
	return cached(key, profiles.globals, fetcher, { maxAge });
};

it('stores the catalog at once and adds what the images say later', async () => {
	let open = () => {};
	const gate = new Promise<void>((resolve) => (open = resolve));
	const fetch = vi.fn(async (url: string) => {
		await gate;
		return new Response(webp(url.includes('moving')));
	});
	vi.stubGlobal('fetch', fetch);

	const source = await load('catalog:first', () => ({
		badges: [badge('moving-a'), badge('still-a'), badge('given', false)],
		paints: [structuredClone(paint)]
	}));
	expect(source.badges.map(({ animated }) => animated)).toEqual([undefined, undefined, false]);
	expect(source.paints?.[0].animated).toBe(false);

	open();
	await vi.waitFor(async () => {
		const stored = await peek<CatalogSource>('catalog:first', profiles.globals);
		expect(stored?.badges.map(({ animated }) => animated)).toEqual([true, false, false]);
	});
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('starts a full refresh from the previous copy', async () => {
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);

	await load('catalog:second', () => ({ badges: [badge('moving-b', true)] }));
	const refreshed = await load('catalog:second', () => ({ badges: [badge('moving-b')] }), 0);

	expect(refreshed.badges[0].animated).toBe(true);
	expect(fetch).not.toHaveBeenCalled();
});

it('only reads the images of the kinds the provider declares', async () => {
	const fetch = vi.fn(async (url: string) => new Response(webp(url.includes('texture'))));
	vi.stubGlobal('fetch', fetch);
	const moving = {
		...paint,
		id: 'moving',
		style: {
			...paint.style,
			image: `url(${image('paint')})`,
			motion: { duration: 1, easing: 'linear', frames: [] }
		}
	};
	const textured = {
		...paint,
		id: 'textured',
		style: { ...paint.style, image: `url(${image('texture')})` }
	};

	const source = await load(
		'catalog:undeclared',
		() => ({ badges: [badge('unread')], paints: [structuredClone(paint), moving, textured] }),
		undefined,
		['paint']
	);
	await vi.waitFor(async () => {
		const stored = await peek<CatalogSource>('catalog:undeclared', profiles.globals);
		expect(stored?.paints?.map(({ animated }) => animated)).toEqual([false, true, true]);
	});
	expect(source.badges[0].animated).toBeUndefined();

	const personal = badge('personal');
	await readNow([personal]);
	expect(personal.animated).toBeUndefined();
	expect(fetch).toHaveBeenCalledTimes(1);
	expect(fetch.mock.calls[0][0]).toBe(image('texture'));
});
