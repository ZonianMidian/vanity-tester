import { describe, expect, it, vi } from 'vitest';
import { createLru } from './lru';

describe('createLru', () => {
	it('drops what was used least when it is full', async () => {
		const remember = createLru<string>(6, (value) => value.length);
		const run = vi.fn(async () => 'abc');

		await remember('a', run);
		await remember('b', run);
		await remember('a', run);
		expect(run).toHaveBeenCalledTimes(2);

		await remember('c', run);
		await remember('a', run);
		expect(run).toHaveBeenCalledTimes(3);
		await remember('b', run);
		expect(run).toHaveBeenCalledTimes(4);
	});

	it('shares the work in progress and forgets failures', async () => {
		const remember = createLru<string>(6, (value) => value.length);
		const fails = vi.fn(() => Promise.reject(new Error('Down')));

		const both = [remember('a', fails), remember('a', fails)];
		await Promise.allSettled(both);
		expect(fails).toHaveBeenCalledTimes(1);
		await expect(remember('a', async () => 'ok')).resolves.toBe('ok');
	});

	it('keeps a result until its promise settles', async () => {
		const remember = createLru<string>(6, (value) => value.length);
		const run = vi.fn(async () => 'abc');
		const late = Promise.withResolvers<void>();

		await remember('a', run, () => late.promise);
		await remember('a', run);
		expect(run).toHaveBeenCalledTimes(1);

		late.resolve();
		await late.promise;
		await remember('a', run);
		expect(run).toHaveBeenCalledTimes(2);
	});
});
