import { beforeEach, expect, it, vi } from 'vitest';

const saved = vi.hoisted(() => new Map<string, string>());
const requestOk = vi.hoisted(() => vi.fn());

vi.mock('./config', () => ({ config: { indexNow: { key: 'abcdef123456' } } }));
vi.mock('./origin', () => ({ configuredOrigin: () => 'https://vanity.example' }));
vi.mock('./logger', () => ({ log: { info: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
vi.mock('./http', () => ({ requestOk }));
vi.mock('./database', () => ({
	statement: () => ({
		get: (url: string) => saved.has(url) && { version: saved.get(url) },
		run: (url: string, version: string) => saved.set(url, version)
	})
}));

async function load() {
	vi.resetModules();
	return import('./indexnow');
}

const sent = () => requestOk.mock.calls.map(([, url]) => new URL(url).searchParams.get('url'));
const settled = () => new Promise((done) => setTimeout(done));

const ada = ['https://vanity.example/user/ada?hl=es', 'https://vanity.example/user/ada'];

beforeEach(() => {
	vi.useRealTimers();
	saved.clear();
	requestOk.mockReset().mockResolvedValue(new Response());
});

it('submits a user once, one request per language', async () => {
	const { submitPage } = await load();
	submitPage('/user/ada');
	submitPage('/user/ada');
	await settled();
	submitPage('/user/ada');
	await settled();

	expect(sent().sort()).toEqual([...ada].sort());
	expect(Object.fromEntries(new URL(requestOk.mock.calls[0][1]).searchParams)).toMatchObject({
		key: 'abcdef123456',
		keyLocation: 'https://vanity.example/abcdef123456.txt'
	});
});

it('submits the site pages again with a new version', async () => {
	const { submitSitePages } = await load();
	submitSitePages();
	await settled();
	const pages = sent();
	expect(pages).toContain('https://vanity.example/');
	expect(pages).toContain('https://vanity.example/api?hl=es');

	submitSitePages();
	await settled();
	expect(requestOk).toHaveBeenCalledTimes(pages.length);

	saved.forEach((_, url) => saved.set(url, '2020.1.1'));
	submitSitePages();
	await settled();
	expect(requestOk).toHaveBeenCalledTimes(pages.length * 2);
});

it('waits after a failure, then submits what was left', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const { submitPage } = await load();
	requestOk.mockRejectedValueOnce(new Error('429'));

	submitPage('/user/ada');
	await settled();
	submitPage('/user/bob');
	await settled();
	expect(requestOk).toHaveBeenCalledTimes(1);

	vi.setSystemTime(Date.now() + 11 * 60 * 1000);
	submitPage('/user/bob');
	await settled();
	expect([...saved.keys()]).toEqual(expect.arrayContaining(ada));
	expect(saved.size).toBe(4);
});
