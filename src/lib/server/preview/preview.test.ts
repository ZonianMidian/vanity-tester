import { samplePages, FRAME_TIME, MAX_FRAMES, asWebp } from './images';
import { isPublicAddress, downloadPublic } from './original';
import { splitRows, rotate } from './rotation';
import { describe, expect, it } from 'vitest';
import { expandGradients } from './paint';

describe('paints of the previews', () => {
	it('writes every repetition of a gradient', () => {
		expect(
			expandGradients('repeating-linear-gradient(90deg, #000000ff 0%, #ffffffff 50%)')
		).toBe(
			'linear-gradient(90deg, #ffffffff 0%, #ffffffff 0%, #000000ff 0%, #ffffffff 50%, #000000ff 50%, #ffffffff 100%)'
		);
	});

	it('does not hang with gradients that barely advance', () => {
		const list = '#000000ff 0%, #FFFFFFff 0.0001%';
		const css = expandGradients(`repeating-linear-gradient(0deg, ${list})`);
		expect(css.match(/#/g)!.length).toBeLessThan(700);
	});
});

describe('samplePages', () => {
	it('follows the delay of each frame', () => {
		expect(samplePages([140, 70, 140])).toEqual([0, 0, 1, 2, 2]);
	});

	it('cuts the long ones', () => {
		expect(samplePages(Array(500).fill(FRAME_TIME))).toHaveLength(MAX_FRAMES);
	});
});

describe('rotation of the providers', () => {
	const logos = Array.from({ length: 32 }, (_, i) => `logo ${i}`);

	it('shows every logo at rest once per loop', () => {
		const steps = rotate(splitRows(logos));
		const resting = steps.filter(({ rows }) => rows.length === 1);
		expect(resting.flatMap(({ rows }) => rows[0].map(({ image }) => image))).toEqual(logos);
		expect(resting[0]).toBe(steps[0]);
	});

	it('stays still with a single row', () => {
		expect(rotate(splitRows(logos.slice(0, 5)))).toHaveLength(1);
	});
});

describe('images of the previews', () => {
	it('asks wsrv.nl for WebP only when the file is another format', () => {
		expect(asWebp('https://devpoland.xyz/badges/4x/admin.avif')).toBe(
			'https://wsrv.nl/?url=https%3A%2F%2Fdevpoland.xyz%2Fbadges%2F4x%2Fadmin.avif&n=-1&output=webp'
		);
		expect(asWebp('https://moddex.tv/badges/admin/4x.webp')).toBe(
			'https://moddex.tv/badges/admin/4x.webp'
		);
	});
});

describe('images that wsrv.nl refuses', () => {
	it.each([
		['93.184.216.34', true],
		['2606:4700::1111', true],
		['127.0.0.1', false],
		['10.1.2.3', false],
		['169.254.169.254', false],
		['172.31.0.1', false],
		['192.168.1.1', false],
		['::1', false],
		['fd00::1', false],
		['fe80::1', false],
		['::ffff:127.0.0.1', false],
		['64:ff9b::7f00:1', false],
		['2002:7f00:1::', false]
	])('only come from public addresses: %s', (address, expected) => {
		expect(isPublicAddress(address)).toBe(expected);
	});

	it.each(['http://example.org/a.png', 'https://127.0.0.1/a.png', 'https://example.org:8443/a'])(
		'are never asked to %s',
		async (address) => {
			await expect(downloadPublic(address)).rejects.toThrow('Not a public address');
		}
	);
});
