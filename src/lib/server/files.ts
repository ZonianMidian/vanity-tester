import { createQueue } from './queue';
import { request } from './http';
import { log } from './logger';

/** Metadata (C2PA, XMP, ICC profiles) can push the answer past the first few KB */
const MAX_BYTES = 512 * 1024;
const TIMEOUT = 5000;
const CONCURRENCY = 12;

/** The start of a file, read only as far as a parser asks */
class FileStart {
	#storage = Buffer.alloc(0);
	#length = 0;
	get bytes() {
		return this.#storage.subarray(0, this.#length);
	}
	#reader: ReadableStreamDefaultReader<Uint8Array>;
	#done = false;

	constructor(reader: ReadableStreamDefaultReader<Uint8Array>) {
		this.#reader = reader;
	}

	/** Whether the first `end` bytes are available */
	async has(end: number): Promise<boolean> {
		if (end > MAX_BYTES) return false;
		while (this.#length < end && !this.#done) {
			const { done, value } = await this.#reader.read();
			if (done) this.#done = true;
			else {
				const length = Math.min(MAX_BYTES, this.#length + value.length);
				if (length > this.#storage.length) {
					const buffer = Buffer.allocUnsafe(
						Math.min(MAX_BYTES, Math.max(length, 256, this.#storage.length * 2))
					);
					this.bytes.copy(buffer);
					this.#storage = buffer;
				}
				this.#storage.set(value.subarray(0, length - this.#length), this.#length);
				this.#length = length;
			}
		}
		return this.#length >= end;
	}
}

/** In extended WebP, bit 1 of the VP8X flags marks animation */
async function webpMotion(file: FileStart): Promise<boolean | null> {
	let extended = false;
	for (let offset = 12; await file.has(offset + 4);) {
		const chunk = file.bytes.toString('latin1', offset, offset + 4);
		if (chunk === 'ANIM' || chunk === 'ANMF') return true;
		if (chunk === 'VP8 ' || chunk === 'VP8L' || chunk === 'ALPH') return false;
		if (chunk === 'VP8X') {
			if (!(await file.has(offset + 9))) return null;
			if (file.bytes[offset + 8] & 2) return true;
			extended = true;
		}
		if (!(await file.has(offset + 8))) break;
		const size = file.bytes.readUInt32LE(offset + 4);
		if (!size) break;
		offset += 8 + size + (size & 1);
	}
	return extended ? false : null;
}

/** APNG declares `acTL` before the first `IDAT` */
async function pngMotion(file: FileStart): Promise<boolean | null> {
	for (let offset = 8; await file.has(offset + 8);) {
		const type = file.bytes.toString('latin1', offset + 4, offset + 8);
		if (type === 'acTL') return true;
		if (type === 'IDAT') return false;
		offset += 12 + file.bytes.readUInt32BE(offset);
	}
	return null;
}

/** Animated AVIF lists the `avis` brand, as the major brand or a compatible one */
async function avifMotion(file: FileStart): Promise<boolean | null> {
	const size = file.bytes.readUInt32BE(0);
	if (size < 16 || size % 4 || !(await file.has(size))) return null;
	let still = false;
	for (let offset = 8; offset + 4 <= size; offset += 4) {
		if (offset === 12) continue;
		const brand = file.bytes.toString('latin1', offset, offset + 4);
		if (brand === 'avis') return true;
		if (brand === 'avif') still = true;
	}
	return still ? false : null;
}

async function readMotion(file: FileStart): Promise<boolean | null> {
	await file.has(16);
	const head = file.bytes;
	if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP')
		return webpMotion(file);
	if (head.toString('hex', 0, 8) === '89504e470d0a1a0a') return pngMotion(file);
	// Nearly every GIF moves, the format survives for that alone
	if (/^GIF8[79]a$/.test(head.toString('latin1', 0, 6))) return true;
	if (head.toString('latin1', 4, 8) === 'ftyp' && head.length >= 16) return avifMotion(file);
	if (head[0] === 0xff && head[1] === 0xd8) return false;
	// SVG has no frames, SMIL and CSS animations inside it are rare enough to ignore
	await file.has(256);
	if (/^\s*(<\?xml|<svg)/i.test(file.bytes.toString('utf8', 0, 256))) return false;
	return null;
}

/** Whether a downloaded image is animated */
export const isMoving = async (file: Uint8Array<ArrayBuffer>): Promise<boolean> =>
	(await readMotion(new FileStart(new Response(file).body!.getReader()))) ?? false;

function inlineImage(url: string): Response {
	const comma = url.indexOf(',');
	if (comma < 0) throw new Error('Missing image payload');
	const payload = url
		.slice(comma + 1, comma + 1 + 3 * MAX_BYTES)
		.replace(/%([\da-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
	return new Response(
		Buffer.from(payload, /;base64$/i.test(url.slice(0, comma)) ? 'base64' : 'latin1')
	);
}

async function detect(url: string): Promise<boolean> {
	const response = /^data:/i.test(url)
		? inlineImage(url)
		: await request(url, {
				headers: { range: `bytes=0-${MAX_BYTES - 1}` },
				timeout: TIMEOUT
			});
	if (!response.ok || !response.body) {
		await response.body?.cancel();
		throw new Error(`${url} answered ${response.status}`);
	}
	// A CDN that ignores the range sends the whole file, reading stops once the answer is known
	const reader = response.body.getReader();
	try {
		const motion = await readMotion(new FileStart(reader));
		if (motion === null) throw new Error('Unknown image format at ' + url);
		return motion;
	} finally {
		await reader.cancel();
	}
}

/** Results for the life of the process, shared by every provider and locale */
const known = new Map<string, boolean | Promise<boolean | undefined>>();
/** Channel badges add up over time, the oldest results are read again if needed */
const MAX_KNOWN = 20_000;

const isGif = (url: string): boolean =>
	/^data:image\/gif[;,]/i.test(url) || /\.gif(?:[?#]|$)/i.test(url);

function resultFor(url: string) {
	if (isGif(url)) return true;
	if (
		/^data:image\/svg\+xml[;,]/i.test(url) ||
		(url.startsWith('/') && /\.svg(?:[?#]|$)/i.test(url))
	)
		return false;
	return known.get(url);
}

export function knownMotion(url: string): boolean | undefined {
	const result = resultFor(url);
	return typeof result === 'boolean' ? result : undefined;
}

export function motionResult(url: string) {
	const result = resultFor(url);
	return result === undefined ? undefined : Promise.resolve(result);
}

const queued = createQueue(CONCURRENCY);

/**
 * Whether an image file is animated, from its own bytes: the extension can't tell a still WebP
 * from an animated one. `undefined` when the file can't be read
 */
export function imageAnimated(url: string): Promise<boolean | undefined> {
	const existing = motionResult(url);
	if (existing) return existing;
	if (url.startsWith('/')) return Promise.resolve(undefined);
	const result = queued(() => detect(url))
		.then((motion) => {
			if (known.get(url) === result) known.set(url, motion);
			return motion;
		})
		.catch((err: unknown) => {
			log.debug('Files', `No animation data for ${url}`, err);
			if (known.get(url) === result) known.delete(url);
			return undefined;
		});
	known.set(url, result);
	if (known.size > MAX_KNOWN) {
		const oldest = known.keys().next().value as string;
		known.delete(oldest);
	}
	return result;
}
