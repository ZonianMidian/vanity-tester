import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { cached } from './cache';

vi.mock('./redis', () => ({ getRedis: () => null }));
vi.mock('./logger', () => ({ log: { warn: vi.fn(), debug: vi.fn() } }));

const profile = { staleAfter: 5, expireAfter: 10, keepFor: 60, memory: 1 };

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

it('serves stale data immediately while one refresh updates the next read', async () => {
	const pending = Promise.withResolvers<string>();
	const source = vi.fn().mockResolvedValueOnce('old').mockReturnValue(pending.promise);
	await cached('stale', profile, source);
	vi.advanceTimersByTime(5000);
	expect(await cached('stale', profile, source)).toBe('old');
	expect(await cached('stale', profile, source)).toBe('old');
	expect(source).toHaveBeenCalledTimes(2);
	pending.resolve('new');
	await vi.advanceTimersByTimeAsync(0);
	expect(await cached('stale', profile, source)).toBe('new');
});

it('uses the expired copy when the source fails', async () => {
	const source = vi.fn().mockResolvedValueOnce('copy').mockRejectedValue(new Error('offline'));
	await cached('expired', profile, source);
	vi.advanceTimersByTime(11000);
	expect(await cached('expired', profile, source)).toBe('copy');
	expect(source).toHaveBeenCalledTimes(2);
});

it('rejects quickly after a failure and retries after the cooldown', async () => {
	const source = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('ok');
	await expect(cached('retry', profile, source)).rejects.toThrow('offline');
	await expect(cached('retry', profile, source)).rejects.toThrow('offline');
	expect(source).toHaveBeenCalledTimes(1);
	vi.advanceTimersByTime(31000);
	expect(await cached('retry', profile, source)).toBe('ok');
});

it.each([true, false])('honors the deadline and keeps loading (copy: %s)', async (copy) => {
	const key = `deadline:${copy}`;
	if (copy) await cached(key, profile, async () => 'old');
	const pending = Promise.withResolvers<string>();
	const source = vi.fn(() => pending.promise);
	const result = cached(key, profile, source, { deadline: 20, maxAge: 0 });
	const check = copy
		? expect(result).resolves.toBe('old')
		: expect(result).rejects.toThrow('20ms');
	await vi.advanceTimersByTimeAsync(20);
	await check;
	pending.resolve('late');
	await vi.advanceTimersByTimeAsync(0);
	expect(await cached(key, profile, source)).toBe('late');
	expect(source).toHaveBeenCalledTimes(1);
});

it('deduplicates simultaneous misses and refreshes early for maxAge', async () => {
	const source = vi.fn().mockResolvedValueOnce(1).mockResolvedValue(2);
	const load = (maxAge?: number) => cached('age', profile, source, { maxAge });
	expect(await Promise.all([load(), load()])).toEqual([1, 1]);
	vi.advanceTimersByTime(2000);
	expect(await load(3)).toBe(1);
	expect(await load(1)).toBe(2);
	expect(source).toHaveBeenCalledTimes(2);
});
