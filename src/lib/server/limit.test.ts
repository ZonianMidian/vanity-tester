import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { LimitError, networkOf, limit } from './limit';

vi.mock('./redis', () => ({ getRedis: () => null }));

beforeEach(() => {
	vi.useFakeTimers({ now: 10_000 });
});

afterEach(() => {
	vi.useRealTimers();
});

it('allows each address up to the limit, and again in the next minute', async () => {
	await limit('test', '1.1.1.1', 2);
	await limit('test', '1.1.1.1', 2);
	await limit('test', '2.2.2.2', 2);

	const error = await limit('test', '1.1.1.1', 2).catch((err) => err);
	expect(error).toBeInstanceOf(LimitError);
	expect(error.retryAfter).toBe(50);

	vi.setSystemTime(60_000);
	await expect(limit('test', '1.1.1.1', 2)).resolves.toBeUndefined();
});

it.each([
	['203.0.113.7', '203.0.113.7'],
	['::ffff:203.0.113.7', '203.0.113.7'],
	['2001:db8:1:2:3:4:5:6', '2001:db8:1:2'],
	['2001:0db8::1', '2001:db8:0:0'],
	['::1', '0:0:0:0'],
	['1.2.3.4:80', '1.2.3.4:80']
])('counts %s as %s', (address, network) => {
	expect(networkOf(address)).toBe(network);
});
