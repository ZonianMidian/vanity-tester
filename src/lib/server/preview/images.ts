import { setTimeout as wait } from 'node:timers/promises';
import { decodeFrames, movingFormat } from './ffmpeg';
import { requestOk } from '#lib/server/http.ts';
import { log } from '#lib/server/logger.ts';
import { blurOriginal } from './original';
import { createLru } from './lru';
import sharp from 'sharp';

const MB = 1024 * 1024;
const MAX_BYTES = 12 * MB;
const TIMEOUT = 20000;
const DEADLINE = 3000;

export const FRAME_TIME = 70;
export const MAX_FRAMES = 56;

export type Frames = string[];

const rememberFile = createLru<Buffer<ArrayBuffer>>(48 * MB, (file) => file.length);
const remember = createLru<Frames | null>(96 * MB, (frames) =>
	(frames ?? []).reduce((sum, frame) => sum + frame.length, 0)
);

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

/** The same image converted by wsrv.nl, for formats that nothing reads here */
export function asWebp(image: string): string {
	const url = new URL(image);
	if (url.origin + url.pathname === PROXY) {
		url.searchParams.set('output', 'webp');
		return url.href;
	}
	if (url.pathname.toLowerCase().endsWith('.webp')) return image;
	return `${PROXY}?${new URLSearchParams({ url: image, n: '-1', output: 'webp' })}`;
}

type Download = () => Promise<Buffer<ArrayBuffer>>;

/** Tried in order. Going through wsrv.nl is slower, and it refuses some domains */
function sourcesOf(url: string): Map<string, Download> {
	const sources = new Map([url, asWebp(url)].map((source) => [source, () => download(source)]));
	if (url.startsWith(PROXY) && new URL(url).searchParams.has('blur')) {
		sources.set(`original:${url}`, () => blurOriginal(url));
	}
	return sources;
}

export const toDataUri = (png: Buffer): string => `data:image/png;base64,${png.toString('base64')}`;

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

/** Mean opacity, of 255, below which a frame looks empty */
const MIN_OPACITY = 8;

/** Page that stands for the whole animation, some start empty */
async function stillPage(source: Buffer, pages: number): Promise<number> {
	if (pages === 1) return 0;
	const alpha = (await sharp(source).ensureAlpha().stats()).channels[3];
	return alpha.mean < MIN_OPACITY ? Math.floor(pages / 2) : 0;
}

async function decode(
	source: Buffer<ArrayBuffer>,
	maxSize: number,
	moving: boolean
): Promise<Frames> {
	const format = moving ? await movingFormat(source) : null;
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

	if (!moving || pages === 1 || !delay) {
		const page = await stillPage(source, pages);
		const still = sharp(source, { density: 288, page }).resize(maxSize, maxSize, size);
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

async function convert(url: string, maxSize: number, moving: boolean): Promise<Frames> {
	let failure: unknown;
	for (const [source, load] of sourcesOf(url)) {
		try {
			return await decode(await rememberFile(source, load), maxSize, moving);
		} catch (err) {
			failure = err;
		}
	}
	throw failure;
}

/** Without a deadline, shared with whoever asked for it before */
export const loadOnce = (url: string, maxSize: number, moving: boolean): Promise<Frames | null> =>
	remember(
		`${maxSize}:${moving}:${url}`,
		() =>
			convert(url, maxSize, moving).catch((err) => {
				log.warn('Preview', `Could not load ${url}`, err);
				return null;
			}),
		(image) => image !== null
	);

/** `null` when the image can't be read in time */
export const loadImage = (url: string, maxSize: number, moving = false): Promise<Frames | null> =>
	Promise.race([loadOnce(url, maxSize, moving), wait(DEADLINE, null, { ref: false })]);
