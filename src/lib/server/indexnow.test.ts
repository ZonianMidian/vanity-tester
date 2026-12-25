import { beforeEach, expect, it, vi } from 'vitest';
import { submitPages } from './indexnow';

const state = vi.hoisted(() => ({ value: undefined as string | undefined }));
const requestOk = vi.hoisted(() => vi.fn());

vi.mock('./config', () => ({ config: { indexNow: { key: 'abcdef123456' } } }));
vi.mock('./origin', () => ({ configuredOrigin: () => 'https://vanity.example' }));
vi.mock('./logger', () => ({ log: { info: vi.fn(), warn: vi.fn() } }));
vi.mock('./http', () => ({ requestOk }));
vi.mock('./database', () => ({
	statement: () => ({
		get: () => state.value && { value: state.value },
		run: (_: string, value: string) => (state.value = value)
	})
}));

beforeEach(() => {
	state.value = undefined;
	requestOk.mockReset().mockResolvedValue(new Response());
});

it('submits the sitemap once per version', async () => {
	await submitPages();
	await submitPages();
	expect(requestOk).toHaveBeenCalledTimes(1);
	expect(JSON.parse(requestOk.mock.calls[0][2].body)).toMatchObject({
		host: 'vanity.example',
		keyLocation: 'https://vanity.example/abcdef123456.txt',
		urlList: expect.arrayContaining([
			'https://vanity.example/',
			'https://vanity.example/?hl=es'
		])
	});

	state.value = 'https://vanity.example 2020.1.1';
	await submitPages();
	expect(requestOk).toHaveBeenCalledTimes(2);
});

it('tries again after a failure', async () => {
	requestOk.mockRejectedValueOnce(new Error('429'));
	await submitPages();
	await submitPages();
	expect(requestOk).toHaveBeenCalledTimes(2);
});
