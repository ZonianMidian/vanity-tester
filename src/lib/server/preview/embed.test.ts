import { type EmbedContent, escapeMarkdown, writeEmbed, link } from './embed';
import { describe, expect, it } from 'vitest';

const url = 'https://vanity.example/user/ada';
const content: EmbedContent = {
	title: 'Ada',
	url,
	label: '3 badges · 1 paint',
	color: '#0102FF',
	avatar: 'https://cdn.example/ada.png',
	picture: 'https://vanity.example/og/u/ada.gif',
	badges: ['One', 'One', 'Two'],
	paint: 'Sun_set',
	channel: null,
	twitch: 'ada'
};

describe('previews on Discord', () => {
	it('lists what the look wears', () => {
		const { accent_color, components } = JSON.parse(writeEmbed(content)).component;
		expect(accent_color).toBe(0x0102ff);
		expect(components[0].components[1].content).toBe('🎨 Sun\\_set\n🏅 One · Two');
	});

	it('fits in the limit of Discord', () => {
		const text = '字*'.repeat(400);
		const embed = writeEmbed({
			...content,
			title: text,
			paint: text,
			badges: Array.from({ length: 30 }, (_, i) => i + text),
			owner: { name: 'a'.repeat(25), url },
			channel: { name: 'b'.repeat(25), url },
			createdAt: '2026-12-24T00:00:00.000Z'
		});
		expect(Buffer.byteLength(embed)).toBeLessThanOrEqual(3000);
	});

	it('does not let names format the text', () => {
		expect(escapeMarkdown('[a](b) <@1>\n# x')).toBe('\\[a\\]\\(b\\) \\<\\@1\\> \\# x');
	});

	it('escapes only the names that can not go in a link', () => {
		expect(link({ name: 'caseoh_', url })).toBe(`[caseoh_](${url})`);
		expect(link({ name: '_a_', url })).toBe('\\_a\\_');
		expect(link({ name: '[a](b)', url })).toBe('\\[a\\]\\(b\\)');
	});
});
