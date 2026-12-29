import type { UploadKind } from '#lib/custom.ts';

import { decodeFrames, movingFormat } from './preview/ffmpeg';
import { MAX_UPLOAD_MB, BADGE_SIZE } from '#lib/custom.ts';
import sharp, { type Sharp } from 'sharp';
import { createQueue } from './queue';
import { RequestError } from './http';
import { readBody } from './body';
import { log } from './logger';

const MAX_SIDE = 4096;
/** Of all the frames together */
const MAX_PIXELS = 100_000_000;
/** The image proxy refuses longer animations */
const MAX_FRAMES = 400;

const VIDEO_SIDE = 480;
const VIDEO_FRAME_TIME = 50;
const VIDEO_FRAMES = 200;
const TIMEOUT = 30;

/** Each one can hold a whole file in memory */
const MAX_ACTIVE = 8;

const queued = createQueue(1);
let active = 0;

const unsupported = () => new RequestError(415, 'error.upload_unsupported');
const tooLarge = () => new RequestError(413, 'error.upload_too_large');

/** From its own bytes, so formats that can point to other files, like SVG, never get decoded */
function readFormat(file: Buffer): 'image' | 'mov' | 'matroska' | null {
	const start = file.toString('latin1', 0, 12);
	if (/^(?:\xff\xd8\xff|\x89PNG|GIF8[79]a|RIFF.{4}WEBP)/s.test(start)) return 'image';
	if (start.startsWith('\x1a\x45\xdf\xa3')) return 'matroska';
	if (start.slice(4, 8) !== 'ftyp') return null;

	const brands = file.toString('latin1', 8, Math.min(file.readUInt32BE(0), 256));
	if (/avi[fs]/.test(brands)) return 'image';
	return /he[iv][cxms]|mi[af]1|msf1/.test(brands) ? null : 'mov';
}

const toBadge = (image: Sharp): Sharp =>
	image.resize(BADGE_SIZE, BADGE_SIZE, { fit: 'contain', background: '#00000000' });

async function readImage(file: Buffer, kind: UploadKind): Promise<Sharp> {
	const unlimited = sharp(file, { limitInputPixels: false });
	const { width, height, pages = 1 } = await unlimited.metadata();
	if (pages > MAX_FRAMES || width * height * pages > MAX_PIXELS) throw tooLarge();

	const image = sharp(file, { animated: true });
	if (pages === 1) image.autoOrient();

	return kind === 'badge'
		? toBadge(image)
		: image.resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true });
}

async function readMoving(
	file: Buffer,
	format: 'apng' | 'mov' | 'matroska',
	kind: UploadKind
): Promise<Sharp> {
	const frames = await decodeFrames(file, format, {
		maxSize: VIDEO_SIDE,
		maxFrames: VIDEO_FRAMES,
		frameTime: VIDEO_FRAME_TIME,
		timeout: TIMEOUT * 1000
	});
	// Once joined, Sharp would resize them as a single tall image
	const sized =
		kind === 'badge'
			? await Promise.all(frames.map((frame) => toBadge(sharp(frame)).png().toBuffer()))
			: frames;

	return sharp(sized, { join: { animated: true } });
}

async function convert(file: Buffer<ArrayBuffer>, kind: UploadKind): Promise<Buffer> {
	const format = readFormat(file);
	if (!format) throw unsupported();

	try {
		const moving = format === 'image' ? await movingFormat(file) : format;
		const image = await (moving ? readMoving(file, moving, kind) : readImage(file, kind));

		return await image
			.webp({ quality: 90, ...(moving && { delay: VIDEO_FRAME_TIME, loop: 0 }) })
			.timeout({ seconds: TIMEOUT })
			.toBuffer();
	} catch (err) {
		if (err instanceof RequestError) throw err;
		log.warn('Convert', 'Could not convert a file', err);
		throw unsupported();
	}
}

/** Always encoded again, which leaves out metadata and anything hidden in the original file */
export const toWebp = (file: Buffer<ArrayBuffer>, kind: UploadKind): Promise<Buffer> =>
	queued(() => convert(file, kind));

export async function convertUpload(upload: Request, kind: UploadKind): Promise<Buffer> {
	// Forms can send other types from any site without asking
	if (!/^(?:image|video)\//.test(upload.headers.get('content-type') ?? '')) throw unsupported();
	if (active >= MAX_ACTIVE) throw new RequestError(503, 'error.uploads_busy');

	active++;
	try {
		const file = await readBody(upload, MAX_UPLOAD_MB * 1024 * 1024, tooLarge);
		return await toWebp(file, kind);
	} finally {
		active--;
	}
}
