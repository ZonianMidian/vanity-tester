import { RequestError } from '#lib/server/http.ts';
import { describe, expect, it } from 'vitest';
import { parseShareRequest } from './parse';

const look = {
	name: 'ZonianMidian',
	user: 'id:475748597',
	channel: null,
	color: '#ff257f',
	badges: ['twitch:vip/1'],
	paint: null,
	overrides: true
};

const custom = (url = 'https://x.dev/a.png', id = 'a') => ({ id, title: '', description: '', url });

describe('parseShareRequest', () => {
	it('accepts a look and normalizes its color', () => {
		expect(parseShareRequest(look)).toEqual({
			...look,
			color: '#FF257F',
			custom: { badges: [], paints: [] }
		});
	});

	it('only keeps the characters a username can have', () => {
		expect(parseShareRequest({ ...look, name: '<b>Zonian</b>' }).name).toBe('bZonianb');
	});

	it.each([
		['nothing', null],
		['a list', []],
		['a color with CSS', { ...look, color: 'red;background:url(//x)' }],
		['a badge that is not a reference', { ...look, badges: [{ ref: 'twitch:vip/1' }] }],
		['too many badges', { ...look, badges: Array(51).fill('twitch:vip/1') }],
		['a huge reference', { ...look, paint: 'x'.repeat(201) }],
		[
			'a custom badge without a web image',
			{ ...look, custom: { badges: [custom('javascript:1')] } }
		],
		[
			'two custom badges with the same ID',
			{ ...look, custom: { badges: [custom(), custom()] } }
		],
		[
			'too many custom badges',
			{
				...look,
				custom: { badges: Array.from({ length: 11 }, (_, i) => custom(undefined, `${i}`)) }
			}
		]
	])('rejects %s', (_, body) => {
		expect(() => parseShareRequest(body)).toThrow(RequestError);
	});
});
