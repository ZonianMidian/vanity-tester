import { linkPreview, isRobot } from './crawlers';
import { describe, expect, it } from 'vitest';

const requestOf = (agent: string) =>
	new Request('https://vanity.example', { headers: { 'user-agent': agent } });

describe('isRobot', () => {
	it.each([
		['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', true],
		['TelegramBot (like TwitterBot)', true],
		['Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)', true],
		['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', false]
	])('%s: %s', (agent, expected) => expect(isRobot(requestOf(agent))).toBe(expected));
});

describe('linkPreview', () => {
	it.each([
		['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', 'moving'],
		['chatterino-api-cache/2.0.3 link-resolver', 'small'],
		['WhatsApp/2.23.20.0', 'still'],
		['Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36', null],
		['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', null],
		['Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)', null],
		['DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)', null]
	])('%s gets %s cards', (agent, expected) => {
		expect(linkPreview(requestOf(agent))).toBe(expected);
	});
});
