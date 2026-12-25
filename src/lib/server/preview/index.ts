import type { PaintStyle, Badge, Paint } from '#lib/types/cosmetics.ts';
import type { Frames } from './images';
import type { Card } from './card';

import { CUSTOM_PROVIDER, BADGE_BLUR, PAINT_BLUR, blurImage, blurStyle } from '#lib/custom.ts';
import { TEXTURE_SIZE, FRAME_TIME, MAX_FRAMES, loadImage } from './images';
import { drawSiteCard, drawCard, fitName, WIDTH } from './card';
import { createQueue } from '#lib/server/queue.ts';
import { etag } from '#lib/server/response.ts';
import { MOVING_PREVIEW } from '#lib/seo.ts';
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

interface PreviewOptions {
	maxAge: number;
	animated?: boolean;
}

interface Preview {
	image: Uint8Array<ArrayBuffer>;
	tag?: string;
	type: 'image/png' | 'image/gif';
	complete: boolean;
}

interface Scene {
	frames: number;
	complete: boolean;
	cardAt: (frame: number) => Card;
}

const { width: ANIMATED_WIDTH, height: ANIMATED_HEIGHT } = MOVING_PREVIEW;
const MAX_RUNNING = 2;

const remember = createLru<Preview>(60);

const queued = createQueue(MAX_RUNNING);

const atFrame = (frames: Frames, frame: number): string => frames[frame % frames.length];

async function toPng(svg: string): Promise<Uint8Array<ArrayBuffer>> {
	return new Uint8Array(await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer());
}

async function toGif({ frames, cardAt }: Scene): Promise<Uint8Array<ArrayBuffer>> {
	const drawFrame = async (i: number): Promise<Buffer> =>
		sharp(Buffer.from(await drawCard(cardAt((i + Math.floor(frames / 2)) % frames))), {
			density: (72 * ANIMATED_WIDTH) / WIDTH
		})
			.resize(ANIMATED_WIDTH, ANIMATED_HEIGHT, { fit: 'fill' })
			.removeAlpha()
			.raw()
			.toBuffer();

	const pages = await Promise.all(Array.from({ length: frames }, (_, i) => drawFrame(i)));

	const gif = sharp(Buffer.concat(pages), {
		raw: {
			width: ANIMATED_WIDTH,
			height: ANIMATED_HEIGHT * frames,
			channels: 3,
			pageHeight: ANIMATED_HEIGHT
		}
	}).gif({ loop: 0, delay: FRAME_TIME, effort: 1, dither: 0.5, interFrameMaxError: 6 });

	return new Uint8Array(await gif.toBuffer());
}

interface PaintFrames {
	frames: number;
	styleAt: (frame: number) => PaintStyle;
}

async function loadPaint(style: PaintStyle): Promise<PaintFrames | null> {
	const parts = await Promise.all(
		style.image.split(/(url\([^)]*\))/).map((part) => {
			const url = part.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
			return url ? loadImage(url, TEXTURE_SIZE) : part;
		})
	);
	if (parts.includes(null)) return null;

	const images = parts.filter((part) => Array.isArray(part));

	return {
		frames: style.motion ? MAX_FRAMES : Math.max(1, ...images.map((image) => image.length)),
		styleAt: (frame) => ({
			...style,
			image: (parts as (string | Frames)[])
				.map((part) => (typeof part === 'string' ? part : `url("${atFrame(part, frame)}")`))
				.join('')
		})
	};
}

async function prepare({ name, color, badges, paint }: PreviewLook): Promise<Scene> {
	const [fontSize, images, style] = await Promise.all([
		fitName(name),
		Promise.all(badges.map((badge) => loadImage(badge.image))),
		paint && loadPaint(paint.style)
	]);

	const pictures = badges.flatMap((badge, i) => {
		const frames = images[i];
		return frames ? { frames, color: badge.color } : [];
	});
	const frames = Math.max(
		1,
		style?.frames ?? 1,
		...pictures.map((picture) => picture.frames.length)
	);

	return {
		frames,
		complete: !images.includes(null) && (!paint || !!style),
		cardAt: (frame) => ({
			name,
			color,
			fontSize,
			badges: pictures.map((picture) => ({
				image: atFrame(picture.frames, frame),
				color: picture.color
			})),
			paint: style?.styleAt(frame) ?? null,
			progress: frames > 1 ? frame / frames : 0.5
		})
	};
}

async function render(look: PreviewLook, animated: boolean): Promise<Preview> {
	const scene = await prepare(look);
	const { frames, complete, cardAt } = scene;
	const motion = look.paint?.style.motion;
	const still = {
		...cardAt(Math.floor(frames / 2)),
		...(motion && { progress: stillProgress(motion) })
	};

	return queued(async () => {
		try {
			return animated && frames > 1
				? { image: await toGif(scene), type: 'image/gif', complete }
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
	{ maxAge, animated = false }: PreviewOptions
): Promise<Response> {
	const look = blurCustom(original);
	const { name, color, badges, paint } = look;
	const key = JSON.stringify([
		animated,
		name,
		color,
		badges.map((badge) => [badge.image, badge.color]),
		paint?.style
	]);

	return toResponse(
		await remember(
			key,
			() => render(look, animated),
			({ complete }) => complete
		),
		maxAge
	);
}

export async function previewSite(maxAge: number): Promise<Response> {
	const render = async (): Promise<Preview> => ({
		image: await toPng(await drawSiteCard()),
		type: 'image/png',
		complete: true
	});

	return toResponse(await remember('site', render, () => true), maxAge);
}
