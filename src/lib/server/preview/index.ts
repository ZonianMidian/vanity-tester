import type { PaintStyle, Badge, Paint } from '#lib/types/cosmetics.ts';
import type { Frames } from './images';
import type { Card } from './card';

import { MAX_BADGE_SIZE, drawSiteCard, TEXT_COLOR, LOGO_SIZE, drawCard, fitName } from './card';
import { CUSTOM_PROVIDER, BADGE_BLUR, PAINT_BLUR, blurImage, blurStyle } from '#lib/custom.ts';
import { MOVING_PREVIEW, SMALL_PREVIEW, SMALL_PARAM, PREVIEW } from '#lib/seo.ts';
import { FRAME_TIME, MAX_FRAMES, loadImage, toDataUri } from './images';
import { providers } from '#lib/server/providers/index.ts';
import { createQueue } from '#lib/server/queue.ts';
import { etag } from '#lib/server/response.ts';
import { log } from '#lib/server/logger.ts';
import { stillProgress } from './paint';
import { createLru } from './lru';
import sharp from 'sharp';

export interface PreviewLook {
	name: string;
	color: string;
	badges: Badge[];
	paint: Paint | null;
}

export type CardFormat = 'still' | 'moving' | 'small';

/** Of an image address like `<id>.gif?small`, `null` for other types */
export function cardFormat(type: string, query: URLSearchParams): CardFormat | null {
	if (type === 'png') return 'still';
	if (type !== 'gif') return null;
	return query.has(SMALL_PARAM) ? 'small' : 'moving';
}

interface PreviewOptions {
	maxAge: number;
	format?: CardFormat;
}

interface Preview {
	image: Uint8Array<ArrayBuffer>;
	tag?: string;
	type: 'image/png' | 'image/gif';
	complete: boolean;
}

interface Scene {
	frames: number;
	/** ms between frames */
	delay: number;
	/** ms into the animation where it shows best on its own */
	best: number;
	complete: boolean;
	cardAt: (time: number) => Card;
}

const DAY = 24 * 60 * 60;
const MB = 1024 * 1024;
const TEXTURE_SIZE = 360;
const MAX_RUNNING = 2;

/** GIFs are smaller than the still cards */
const sizes = { still: PREVIEW, moving: MOVING_PREVIEW, small: SMALL_PREVIEW };

const remember = createLru<Preview>(128 * MB, ({ image }) => image.length);

const queued = createQueue(MAX_RUNNING);

const frameAt = (frames: Frames, time: number): string =>
	frames[Math.floor(time / FRAME_TIME) % frames.length];

const durationOf = (frames: Frames): number => (frames.length > 1 ? frames.length * FRAME_TIME : 0);

async function toPng(svg: string): Promise<Uint8Array<ArrayBuffer>> {
	return new Uint8Array(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());
}

async function toGif(
	{ frames, delay, best, cardAt }: Scene,
	{ width, height }: { width: number; height: number }
): Promise<Uint8Array<ArrayBuffer>> {
	// Some chats only show the first frame
	const drawFrame = async (i: number): Promise<Buffer> =>
		sharp(Buffer.from(await drawCard(cardAt(best + i * delay))), {
			density: (72 * width) / PREVIEW.width
		})
			.resize(width, height, { fit: 'fill' })
			.removeAlpha()
			.raw()
			.toBuffer();

	const pages = await Promise.all(Array.from({ length: frames }, (_, i) => drawFrame(i)));

	const gif = sharp(Buffer.concat(pages), {
		raw: { width, height: height * frames, channels: 3, pageHeight: height }
	}).gif({ loop: 0, delay, effort: 1, dither: 0.5, interFrameMaxError: 6 });

	return new Uint8Array(await gif.toBuffer());
}

interface LoadedPaint {
	/** ms per loop, 0 when nothing moves */
	duration: number;
	best: number;
	styleAt: (time: number) => PaintStyle;
}

/** The paint with its textures inlined, `null` if one can't be loaded */
async function loadPaint(style: PaintStyle): Promise<LoadedPaint | null> {
	const parts = await Promise.all(
		style.image.split(/(url\([^)]*\))/).map((part) => {
			const url = part.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
			return url ? loadImage(url, TEXTURE_SIZE, true) : part;
		})
	);
	if (parts.includes(null)) return null;

	const { motion } = style;
	const textures = parts.filter((part) => Array.isArray(part));
	const duration = Math.max(motion?.duration ?? 0, ...textures.map(durationOf));

	// The one with the most detail: shines cross the name in a few frames and leave the rest empty
	const detail = Array.from({ length: Math.round(duration / FRAME_TIME) }, (_, frame) =>
		textures.reduce((sum, texture) => sum + frameAt(texture, frame * FRAME_TIME).length, 0)
	);

	return {
		duration,
		best: motion
			? stillProgress(motion) * motion.duration
			: Math.max(0, detail.indexOf(Math.max(...detail))) * FRAME_TIME,
		styleAt: (time) => ({
			...style,
			image: (parts as (string | Frames)[])
				.map((part) => (typeof part === 'string' ? part : `url("${frameAt(part, time)}")`))
				.join('')
		})
	};
}

async function prepare(
	{ name, color, badges, paint }: PreviewLook,
	format: CardFormat
): Promise<Scene> {
	const badgeSize = Math.ceil((MAX_BADGE_SIZE * sizes[format].width) / PREVIEW.width);
	const [fontSize, images, style] = await Promise.all([
		fitName(name),
		Promise.all(badges.map(({ image }) => loadImage(image, badgeSize, format !== 'still'))),
		paint && loadPaint(paint.style)
	]);

	const pictures = badges.flatMap((badge, i) => {
		const frames = images[i];
		return frames ? { frames, color: badge.color } : [];
	});

	// Each part keeps its own pace, and loops longer than the frame limit have slower frames
	const duration = Math.max(
		style?.duration ?? 0,
		...pictures.map(({ frames }) => durationOf(frames))
	);
	const frames = duration
		? Math.min(MAX_FRAMES, Math.max(2, Math.round(duration / FRAME_TIME)))
		: 1;
	const cycle = paint?.style.motion?.duration;

	return {
		frames,
		delay: Math.round(duration / frames),
		best: style ? style.best : duration / 2,
		complete: !images.includes(null) && (!paint || !!style),
		cardAt: (time) => ({
			name,
			color,
			fontSize,
			badges: pictures.map((picture) => ({
				image: frameAt(picture.frames, time),
				color: picture.color
			})),
			paint: style?.styleAt(time) ?? null,
			progress: cycle ? (time % cycle) / cycle : 0.5
		})
	};
}

async function render(look: PreviewLook, format: CardFormat): Promise<Preview> {
	const scene = await prepare(look, format);
	// Its images may be as small as the animation would be
	if (format !== 'still' && scene.frames === 1) return render(look, 'still');

	const { complete } = scene;
	const still = scene.cardAt(scene.best);

	return queued(async () => {
		try {
			return format !== 'still'
				? { image: await toGif(scene, sizes[format]), type: 'image/gif', complete }
				: { image: await toPng(await drawCard(still)), type: 'image/png', complete };
		} catch (err) {
			log.warn('Preview', `Could not draw "${look.name}" as it is`, err);

			const image = await toPng(await drawCard({ ...still, paint: null }));
			return { image, type: 'image/png', complete: false };
		}
	});
}

function toResponse(preview: Preview, maxAge: number): Response {
	const { image, type, complete } = preview;
	preview.tag ??= etag(image);
	return new Response(image, {
		headers: {
			ETag: preview.tag,
			'Content-Type': type,
			'Cache-Control': `public, max-age=${complete ? maxAge : 60}`
		}
	});
}

/** Blur custom images because previews appear outside the site */
const blurCustom = ({ badges, paint, ...look }: PreviewLook): PreviewLook => ({
	...look,
	badges: badges.map((badge) =>
		badge.provider === CUSTOM_PROVIDER
			? { ...badge, image: blurImage(badge.image, BADGE_BLUR) }
			: badge
	),
	paint:
		paint?.provider === CUSTOM_PROVIDER
			? { ...paint, style: blurStyle(paint.style, PAINT_BLUR) }
			: paint
});

export async function previewLook(
	original: PreviewLook,
	{ maxAge, format = 'still' }: PreviewOptions
): Promise<Response> {
	const look = blurCustom(original);
	const { name, color, badges, paint } = look;
	const key = JSON.stringify([
		format,
		name,
		color,
		badges.map((badge) => [badge.image, badge.color]),
		paint?.style
	]);

	return toResponse(
		await remember(
			key,
			() => render(look, format),
			({ complete }) => complete
		),
		maxAge
	);
}

const logoFiles = import.meta.glob<string>('../../../../static/logos/*.{svg,webp}', {
	query: '?inline',
	import: 'default',
	eager: true
});

async function logoImage(path: string): Promise<string[]> {
	const file = Object.entries(logoFiles).find(([name]) => name.endsWith(path))?.[1];
	if (!file) return [];

	const source = Buffer.from(await (await fetch(file)).arrayBuffer());
	// The dark logo of FrankerFaceZ would not show on the background
	const visible = path.endsWith('.svg')
		? Buffer.from(source.toString().replaceAll('#271f3e', TEXT_COLOR))
		: source;
	const png = await sharp(visible, { density: 288 })
		.resize(LOGO_SIZE * 2, LOGO_SIZE * 2, { fit: 'contain', background: '#0000' })
		.png()
		.toBuffer();
	return [toDataUri(png)];
}

/** Name of the site and the main providers, which are the ones with an order */
export async function previewSite(): Promise<Response> {
	const render = async (): Promise<Preview> => {
		const logos = providers.flatMap(({ logo, order }) =>
			logo && order !== undefined ? logoImage(logo) : []
		);
		return {
			image: await toPng(await drawSiteCard((await Promise.all(logos)).flat())),
			type: 'image/png',
			complete: true
		};
	};

	return toResponse(await remember('site', render, () => true), DAY);
}
