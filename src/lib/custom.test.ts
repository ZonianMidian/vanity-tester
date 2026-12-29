import {
	writePaintCode,
	parseImageUrl,
	readPaintCode,
	toCustomBadge,
	toPackedColor,
	createLayer,
	designStyle,
	badgeImage,
	MAX_CUSTOM,
	readCustom,
	blurStyle
} from './custom';
import { describe, expect, it } from 'vitest';

const red = toPackedColor('#FF0000');
const blue = toPackedColor('#0000FF', 0.5);

describe('parseImageUrl', () => {
	it.each([
		['https://example.org/a.png', 'https://example.org/a.png'],
		['  http://example.org/a b.gif ', 'http://example.org/a%20b.gif'],
		['javascript:alert(1)', null],
		['data:image/png;base64,AAAA', null],
		['https://user:pass@example.org/a.png', null],
		['not a link', null],
		[`https://example.org/${'a'.repeat(500)}`, null]
	])('%s', (value, expected) => {
		expect(parseImageUrl(value)).toBe(expected);
	});
});

describe('custom badges', () => {
	it('load their image through wsrv.nl without breaking the CSS', () => {
		const badge = toCustomBadge({
			id: 'a',
			title: '',
			description: '',
			url: "https://example.org/a(1)'.png?x=1&y=2"
		});

		expect(badge).toMatchObject({ ref: 'custom:a', provider: 'custom', slot: 'a' });
		expect(badge.title).toBe('Custom');
		expect(badge.image).toMatch(/^https:\/\/wsrv\.nl\/\?url=https%3A%2F%2Fexample\.org/);
		expect(badge.image).not.toContain('blur=');
		expect(badge.image).not.toMatch(/[()'"]/);
	});

	it.each([
		['https://example.org/a.png', true],
		['http://example.org/a.png', false],
		['https://192.168.1.1/a.png', false],
		['https://[::1]/a.png', false],
		['https://localhost/a.png', false],
		['https://router.local/a.png', false]
	])('fall back to the original only when it is public: %s', (url, expected) => {
		expect(new URL(badgeImage(url)).searchParams.has('default')).toBe(expected);
	});
});

describe('designStyle', () => {
	it('turns the layers into CSS, the first one on top, like the 7TV extension', () => {
		const style = designStyle({
			color: blue,
			gradients: [
				{ ...createLayer('LINEAR_GRADIENT', [{ at: 0, color: red }]), angle: 45 },
				{
					...createLayer('RADIAL_GRADIENT', [
						{ at: 0.25, color: red },
						{ at: 1, color: blue }
					]),
					repeat: true,
					shape: 'ellipse',
					size: [0.5, 1],
					at: [0.1, 0],
					canvas_repeat: 'repeat-x'
				},
				{ ...createLayer('URL'), image_url: 'https://example.org/a.gif' }
			],
			shadows: [{ x_offset: 1, y_offset: -1, radius: 2, color: red }]
		});

		expect(style.image).toBe(
			[
				'linear-gradient(45deg, #FF0000 0%, #FF0000 0%)',
				'repeating-radial-gradient(ellipse, #FF0000 25%, #0000FF80 100%)',
				`url("https://wsrv.nl/?url=https%3A%2F%2Fexample.org%2Fa.gif&n=-1&w=256&h=256&fit=inside&output=webp&default=1")`,
				'linear-gradient(#0000FF80, #0000FF80)'
			].join(', ')
		);
		expect(style.layout).toEqual({
			position: '0% 0%, 10% 0%, 0% 0%, 0% 0%',
			size: '100% 100%, 50% 100%, 100% 100%, 100% 100%',
			repeat: 'no-repeat, repeat-x, no-repeat, repeat'
		});
		expect(style.filter).toBe('drop-shadow(#FF0000 1px -1px 2px)');
		expect(blurStyle(style, 5).image).toContain('&fit=inside&output=webp&blur=5")');
		expect(blurStyle(style, 5).image.match(/blur=/g)).toHaveLength(1);
	});
});

describe('readCustom', () => {
	const badge = { id: 'a', title: 'A', description: '', url: 'https://example.org/a.png' };

	it('rejects what the server should not store', () => {
		expect(readCustom({ badges: [{ ...badge, id: 'a b' }] })).toBeNull();
		expect(readCustom({ badges: [badge, badge] })).toBeNull();
		expect(readCustom({ paints: [{ id: 'p' }] })).toBeNull();
		expect(readCustom({ badges: Array(MAX_CUSTOM + 1).fill(badge) })).toBeNull();
		expect(readCustom(undefined)).toEqual({ badges: [], paints: [] });
	});

	it('limits the numbers of the paints instead of trusting them', () => {
		const custom = readCustom({
			paints: [
				{
					id: 'p',
					title: 'P',
					design: {
						color: 'red',
						gradients: [
							{
								function: 'linear-gradient',
								angle: 1e9,
								size: [0, 99],
								stops: [{ at: 7, color: red }, { at: 0 }],
								image_url: 'https://example.org/ignored.png'
							},
							{ function: 'expression(alert(1))' }
						],
						shadows: [{ x_offset: '3', y_offset: -900, radius: -1, color: red }]
					}
				}
			]
		});

		expect(custom?.paints[0].design).toEqual({
			color: null,
			gradients: [
				{
					...createLayer('LINEAR_GRADIENT', [{ at: 1, color: red }]),
					angle: 360,
					size: [0.01, 10]
				}
			],
			shadows: [{ x_offset: 3, y_offset: -20, radius: 0, color: red }]
		});
	});
});

describe('paint code', () => {
	it('can be read back after exporting it', () => {
		const design = {
			color: red,
			gradients: [createLayer('CONIC_GRADIENT')],
			shadows: [{ x_offset: 0, y_offset: 1, radius: 0.5, color: blue }]
		};
		const code = writePaintCode({ id: 'p', title: 'Mine', design });

		expect(JSON.parse(code)).toMatchObject({ id: 'p', kind: 'PAINT', provider: '7TV' });
		expect(readPaintCode(code)).toEqual({ title: 'Mine', design });
	});
});
