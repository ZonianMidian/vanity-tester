import { describe, expect, it } from 'vitest';
import { publicOrigin } from './origin';

describe('publicOrigin', () => {
	const of = (url: string, configured: string | null = null) =>
		publicOrigin(new URL(url), configured);

	it('prefers the configured origin', () => {
		expect(of('http://127.0.0.1:5639/api', 'https://vanity.example')).toBe(
			'https://vanity.example'
		);
	});

	it('answers https for a public host reached over plain http', () => {
		expect(of('http://vanity.example/sitemap.xml')).toBe('https://vanity.example');
		expect(of('https://vanity.example/')).toBe('https://vanity.example');
	});

	it.each(['http://localhost:5639', 'http://192.168.1.20', 'http://vanity.example:5639'])(
		'leaves %s alone',
		(origin) => {
			expect(of(`${origin}/api`)).toBe(origin);
		}
	);
});
