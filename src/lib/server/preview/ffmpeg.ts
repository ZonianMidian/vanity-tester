import { createQueue } from '#lib/server/queue.ts';
import { isMoving } from '#lib/server/files.ts';
import { execFile } from 'node:child_process';

type Format = 'mov' | 'apng' | 'matroska';

interface Stream {
	index: number;
	pix_fmt?: string;
	nb_frames?: string;
}

interface FrameOptions {
	maxSize: number;
	maxFrames: number;
	/** Milliseconds between frames */
	frameTime: number;
	timeout?: number;
}

const TIMEOUT = 10_000;
const MAX_OUTPUT = 96 * 1024 * 1024;
const MAX_PIXELS = 4096 * 4096;

const queued = createQueue(2);

function run(command: string, args: string[], input: Buffer, timeout = TIMEOUT): Promise<Buffer> {
	const options = {
		killSignal: 'SIGKILL',
		maxBuffer: MAX_OUTPUT,
		windowsHide: true,
		encoding: 'buffer',
		timeout
	} as const;

	return new Promise((resolve, reject) => {
		const { stdin } = execFile(command, ['-v', 'error', ...args], options, (err, output) =>
			err ? reject(err) : resolve(output)
		);
		// It may stop reading once it has enough frames, and failures already reach the callback
		stdin?.on('error', () => {});
		stdin?.end(input);
	});
}

/**
 * The format is never guessed, because some of the ones FFmpeg knows can open other files. Videos
 * often have their index at the end, and only the cache lets it go back
 */
const readAs = (format: Format): string[] => [
	...['-protocol_whitelist', 'cache,pipe', '-max_pixels', `${MAX_PIXELS}`],
	...['-f', format, '-i', format === 'mov' ? 'cache:pipe:0' : 'pipe:0']
];

/** Animated AVIFs also hold a still image, and their transparency is a gray video on its own */
async function findStreams(file: Buffer): Promise<string> {
	const args = ['-show_entries', 'stream=index,pix_fmt,nb_frames', '-of', 'json'];
	const input = ['-select_streams', 'v', ...readAs('mov')];
	const output = await run('ffprobe', [...args, ...input], file);
	const { streams } = JSON.parse(output.toString()) as { streams: Stream[] };

	const framesOf = ({ nb_frames }: Stream): number => Number(nb_frames) || 0;
	const longest = Math.max(...streams.map(framesOf));
	const [color, alpha] = streams.filter((stream) => framesOf(stream) === longest);

	return alpha?.pix_fmt?.startsWith('gray')
		? `[0:${color.index}][0:${alpha.index}]alphamerge`
		: `[0:${color.index}]null`;
}

function splitPngs(data: Buffer): Buffer[] {
	const images: Buffer[] = [];
	let start = 0;
	let offset = 8;

	while (offset < data.length) {
		const type = data.toString('latin1', offset + 4, offset + 8);
		offset += 12 + data.readUInt32BE(offset);
		if (type !== 'IEND') continue;

		images.push(data.subarray(start, offset));
		start = offset;
		offset += 8;
	}

	return images;
}

/** Animated AVIF and APNG, which Sharp rejects or reads as still images */
export async function movingFormat(file: Buffer<ArrayBuffer>): Promise<Format | null> {
	const format = file.toString('latin1', 1, 4) === 'PNG' ? 'apng' : 'mov';
	const isKnown = format === 'apng' || file.toString('latin1', 4, 8) === 'ftyp';
	return isKnown && (await isMoving(file)) ? format : null;
}

/** PNG frames of a moving image or video at a constant pace */
export const decodeFrames = (
	file: Buffer,
	format: Format,
	{ maxSize, maxFrames, frameTime, timeout }: FrameOptions
): Promise<Buffer[]> =>
	queued(async () => {
		const source = format === 'mov' ? await findStreams(file) : '[0:v:0]null';
		const size = `w='min(iw,${maxSize})':h='min(ih,${maxSize})'`;
		const filters = [
			source,
			`fps=1000/${frameTime}`,
			`scale=${size}:force_original_aspect_ratio=decrease`,
			'format=rgba'
		].join(',');

		const output = await run(
			'ffmpeg',
			[
				...['-threads', '1'],
				...readAs(format),
				...['-filter_complex', filters, '-frames:v', `${maxFrames}`],
				...['-c:v', 'png', '-f', 'image2pipe', 'pipe:1']
			],
			file,
			timeout
		);

		const frames = splitPngs(output);
		if (!frames.length) throw new Error('FFmpeg found no frames');
		return frames;
	});
