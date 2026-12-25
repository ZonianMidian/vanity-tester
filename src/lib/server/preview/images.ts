import { setTimeout as wait } from 'node:timers/promises';
import { decodeFrames, movingFormat } from './ffmpeg';
import { requestOk } from '#lib/server/http.ts';
import { log } from '#lib/server/logger.ts';
import { createLru } from './lru';
import sharp from 'sharp';

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_SIZE = 160;

export const TEXTURE_SIZE = 360;
const TIMEOUT = 20000;
const DEADLINE = 5000;

export const FRAME_TIME = 70;
export const MAX_FRAMES = 56;

export type Frames = string[];

const remember = createLru<Frames | null>(150);

async function download(url: string): Promise<Buffer<ArrayBuffer>> {
	if (new URL(url).protocol !== 'https:') throw new Error('Only https images are allowed');

	const res = await requestOk('Preview', url, { timeout: TIMEOUT, redirect: 'error' });
	const chunks: Uint8Array[] = [];
	let size = 0;

	for await (const chunk of res.body ?? []) {
		size += chunk.length;
		if (size > MAX_BYTES) throw new Error('The image is too big');
		chunks.push(chunk);
	}

	return Buffer.concat(chunks);
}

const PROXY = 'https://wsrv.nl/';

/** Badges that are not WebP are converted by wsrv.nl, so they reach Sharp in a format it reads */
export function asWebp(image: string): string {
	const url = new URL(image);
	if (url.origin + url.pathname === PROXY) {
		url.searchParams.set('output', 'webp');
		return url.href;
	}
	if (url.pathname.toLowerCase().endsWith('.webp')) return image;
	return `${PROXY}?${new URLSearchParams({ url: image, n: '-1', output: 'webp' })}`;
}

/**
 * Addresses to try in order. wsrv.nl refuses some domains, such as every .xyz one, and leaves
 * animated AVIFs still
 */
function sourcesOf(url: string): string[] {
	const isAvif = new URL(url).pathname.toLowerCase().endsWith('.avif');
	return [...new Set(isAvif ? [url, asWebp(url)] : [asWebp(url), url])];
}

const toDataUri = (png: Buffer): string => `data:image/png;base64,${png.toString('base64')}`;

export function samplePages(delays: number[]): number[] {
	const times = delays.map((delay) => (delay <= 10 ? 100 : delay));
	const total = times.reduce((sum, time) => sum + time, 0);
	const frames = Math.min(MAX_FRAMES, Math.max(1, Math.round(total / FRAME_TIME)));

	let page = 0;
	let end = times[0];

	return Array.from({ length: frames }, (_, i) => {
		while (i * FRAME_TIME >= end && page < times.length - 1) end += times[++page];
		return page;
	});
}

async function decode(source: Buffer<ArrayBuffer>, maxSize: number): Promise<Frames> {
	const format = await movingFormat(source);
	if (format) {
		try {
			const options = { maxSize, maxFrames: MAX_FRAMES, frameTime: FRAME_TIME };
			return (await decodeFrames(source, format, options)).map(toDataUri);
		} catch (err) {
			log.warn('Preview', 'FFmpeg could not read an animated image', err);
		}
	}

	const { pages = 1, delay } = await sharp(source).metadata();
	const size = { fit: 'inside', withoutEnlargement: true } as const;

	if (pages === 1 || !delay) {
		const still = sharp(source, { density: 288 }).resize(maxSize, maxSize, size);
		return [toDataUri(await still.png().toBuffer())];
	}

	const sampled = samplePages(delay);
	const { data, info } = await sharp(source, { pages: sampled.at(-1)! + 1 })
		.resize(maxSize, maxSize, size)
		.ensureAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });

	const { width, channels } = info;
	const height = info.pageHeight ?? info.height;
	const bytes = width * height * channels;

	const images = new Map<number, Promise<string>>();
	for (const page of new Set(sampled)) {
		const pixels = data.subarray(page * bytes, (page + 1) * bytes);
		const image = sharp(pixels, { raw: { width, height, channels } }).png();
		images.set(page, image.toBuffer().then(toDataUri));
	}

	return Promise.all(sampled.map((page) => images.get(page)!));
}

async function convert(url: string, maxSize: number): Promise<Frames> {
	let failure: unknown;
	for (const source of sourcesOf(url)) {
		try {
			return await decode(await download(source), maxSize);
		} catch (err) {
			failure = err;
		}
	}
	throw failure;
}

const loadOnce = (url: string, maxSize: number): Promise<Frames | null> =>
	remember(
		`${maxSize}:${url}`,
		() =>
			convert(url, maxSize).catch((err) => {
				log.warn('Preview', `Could not load ${url}`, err);
				return null;
			}),
		(image) => image !== null
	);

export const loadImage = (url: string, maxSize = MAX_SIZE): Promise<Frames | null> =>
	Promise.race([loadOnce(url, maxSize), wait(DEADLINE, null, { ref: false })]);
