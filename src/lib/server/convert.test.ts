import { spawnSync } from 'node:child_process';
import { expect, it } from 'vitest';
import { toWebp } from './convert';
import sharp from 'sharp';

const picture = (width: number, height: number) =>
	sharp({ create: { width, height, channels: 4, background: '#ff5f6d80' } });

const file = (content: Buffer | string) => Buffer.from(content as string);

it('makes badges as big as the ones of Twitch and keeps the size of paints', async () => {
	const source = file(
		await picture(300, 100)
			.withExif({ IFD0: { Artist: 'Somebody' } })
			.jpeg()
			.toBuffer()
	);
	const badge = await sharp(await toWebp(source, 'badge')).metadata();
	expect(badge).toMatchObject({ format: 'webp', width: 72, height: 72, hasAlpha: true });

	const paint = await sharp(await toWebp(source, 'paint')).metadata();
	expect(paint).toMatchObject({ format: 'webp', width: 300, height: 100 });
	expect(paint.exif).toBeUndefined();
});

it('keeps the animation', async () => {
	const frames = await Promise.all(
		['#f00', '#0f0', '#00f'].map((background) =>
			sharp({ create: { width: 20, height: 10, channels: 3, background } })
				.png()
				.toBuffer()
		)
	);
	const gif = await sharp(frames, { join: { animated: true } })
		.gif({ delay: [50, 100, 150] })
		.toBuffer();

	const badge = await sharp(await toWebp(file(gif), 'badge'), {
		animated: true
	}).metadata();
	expect(badge).toMatchObject({ pages: 3, delay: [50, 100, 150], width: 72, pageHeight: 72 });
});

const makeVideo = () =>
	spawnSync('ffmpeg', [
		...['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=20:d=1', '-c:v', 'libvpx'],
		...['-f', 'webm', 'pipe:1']
	]).stdout;

it.skipIf(!makeVideo()?.length)('turns videos into animations', async () => {
	const badge = await sharp(await toWebp(file(makeVideo()), 'badge'), {
		animated: true
	}).metadata();
	expect(badge).toMatchObject({ format: 'webp', width: 72, pageHeight: 72 });
	expect(badge.pages).toBeGreaterThan(10);
});

it.each([
	['SVG', '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'],
	['a web page', '<!doctype html><script>alert(1)</script>'],
	['a playlist', '#EXTM3U\nfile:///etc/passwd'],
	['a broken image', '\x89PNG\r\n\x1a\nnothing else'],
	['nothing', '']
])('rejects %s', async (_, content) => {
	const promise = toWebp(Buffer.from(content, 'latin1'), 'paint');
	await expect(promise).rejects.toMatchObject({ status: 415 });
});

it('rejects small files that decode to huge images', async () => {
	const bomb = await picture(12_000, 12_000).png({ compressionLevel: 9 }).toBuffer();
	await expect(toWebp(file(bomb), 'paint')).rejects.toMatchObject({ status: 413 });
});
