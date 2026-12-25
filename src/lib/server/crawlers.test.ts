import { describe, expect, it } from 'vitest';
import { linkPreview } from './crawlers';

describe('linkPreview', () => {
	it.each([
		['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'moving'],
		['chatterino-api-cache/2.0.3 link-resolver', 'small'],
		['WhatsApp/2.23.20.0', 'still'],
		['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', null]
	])('%s gets %s cards', (agent, expected) => {
		const request = new Request('https://vanity.example', {
			headers: { 'user-agent': agent }
		});
		expect(linkPreview(request)).toBe(expected);
	});
});
