import { afterEach, describe, expect, it, vi } from 'vitest';
import { imageAnimated } from './files';

vi.mock('./logger', () => ({
	log: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));

let n = 0;
const url = () => `https://cdn.example.com/${++n}.img`;

afterEach(() => vi.unstubAllGlobals());

const png = (...chunks: string[]) =>
	Buffer.concat([
		Buffer.from('89504e470d0a1a0a', 'hex'),
		...chunks.map((type) => {
			const chunk = Buffer.alloc(16);
			chunk.writeUInt32BE(4);
			chunk.write(type, 4);
			return chunk;
		})
	]);

const avif = (major: string, ...compatible: string[]) => {
	const box = Buffer.alloc(16 + compatible.length * 4);
	box.writeUInt32BE(box.length);
	box.write('ftyp' + major, 4);
	compatible.forEach((brand, i) => box.write(brand, 16 + i * 4));
	return box;
};

const webp = (chunk: string, flags: number) => {
	const bytes = Buffer.alloc(21);
	bytes.write('RIFF');
	bytes.write('WEBP' + chunk, 8);
	bytes[20] = flags;
	return bytes;
};

describe('image animation', () => {
	it.each([
		['animated WebP', webp('VP8X', 0x12), true],
		['still extended WebP', webp('VP8X', 16), false],
		['simple WebP', webp('VP8 ', 0), false],
		['APNG', png('IHDR', 'acTL', 'IDAT'), true],
		['PNG', png('IHDR', 'IDAT'), false],
		['GIF', Buffer.from('GIF89a'), true],
		['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), false],
		['animated AVIF', avif('avif', 'mif1', 'avis', 'msf1'), true],
		['AVIF', avif('avif', 'mif1', 'miaf'), false]
	])('reads %s once, even when the range is ignored', async (_, bytes, animated) => {
		const fetch = vi.fn(async () => new Response(Buffer.concat([bytes, Buffer.alloc(10_000)])));
		vi.stubGlobal('fetch', fetch);
		const image = url();
		expect(await imageAnimated(image)).toBe(animated);
		expect(await imageAnimated(image)).toBe(animated);
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	const pngMetadata = Buffer.alloc(12 + 15_000);
	pngMetadata.writeUInt32BE(15_000);
	pngMetadata.write('iTXt', 4);

	it.each([
		['APNG', Buffer.concat([png('IHDR'), pngMetadata, png('acTL').subarray(8)]), true],
		['PNG', Buffer.concat([png('IHDR'), pngMetadata, png('IDAT').subarray(8)]), false]
	])('reads %s past the metadata at its start', async (_, file, animated) => {
		vi.stubGlobal('fetch', async () => new Response(file, { status: 206 }));
		expect(await imageAnimated(url())).toBe(animated);
	});

	it('retries an inconclusive response', async () => {
		const fetch = vi
			.fn(async () => new Response(webp('VP8X', 0x12)))
			.mockResolvedValueOnce(new Response('plain text'));
		vi.stubGlobal('fetch', fetch);
		const image = url();
		expect(await imageAnimated(image)).toBeUndefined();
		expect(await imageAnimated(image)).toBe(true);
		expect(fetch).toHaveBeenCalledTimes(2);
	});
});
