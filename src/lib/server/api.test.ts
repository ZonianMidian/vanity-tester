import { GET } from '../../routes/api/users/[user]/+server';
import { beforeEach, expect, it, vi } from 'vitest';
import { limitVisitor, LimitError } from './limit';
import { publicText, etag } from './response';
import { resolveUser } from './users';
import { RequestError } from './http';

vi.mock('./limit', async (load) => ({
	...(await load<typeof import('./limit')>()),
	limitVisitor: vi.fn()
}));
vi.mock('./users', () => ({ resolveUser: vi.fn() }));
vi.mock('./providers', () => ({
	providers: ['first', 'second', 'empty'].map((id) => ({
		id,
		name: id,
		website: '',
		catalog: async () => ({
			badges: [{ id: 'a', title: 'Badge', image: '', users: id === 'empty' ? [] : ['1'] }],
			paints: [{ id: 'p', title: 'Paint', style: { image: '', opacity: null, filter: null } }]
		}),
		user: async () => (id === 'empty' ? {} : { paints: ['p'], activePaint: 'p' })
	}))
}));
vi.mock('./redis', () => ({ getRedis: () => null }));

const request = (query = '') => {
	const url = new URL('https://example.org/api/users/rubius' + query);
	return GET({ request: new Request(url), params: { user: 'rubius' }, url } as Parameters<
		typeof GET
	>[0]);
};

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(resolveUser).mockImplementation(async (login) => {
		if (login === 'missing') throw new RequestError(404, 'error.user_not_found');
		return {
			id: login === 'rubius' ? '1' : '2',
			login,
			name: login,
			color: null,
			avatar: null
		};
	});
});

it('looks up the channel once and groups owned cosmetics in provider order', async () => {
	const response = await request('?channel=example');
	expect(resolveUser).toHaveBeenCalledTimes(2);
	expect(response.headers.get('cache-control')).toBe('public, max-age=60');
	const body = await response.text();
	expect(response.headers.get('etag')).toBe(etag(body));
	expect(JSON.parse(body)).toMatchObject({
		channel: { channel: { login: 'example' } },
		providers: ['first', 'second'].map((id) => ({
			id,
			badges: [{ ref: id + ':a', active: true }],
			paints: [{ ref: id + ':p', active: true }]
		}))
	});
});

it.each(['1', 'true'])('limits fresh=%s and skips HTTP caching', async (fresh) => {
	const response = await request('?fresh=' + fresh);
	expect(limitVisitor).toHaveBeenCalledWith(expect.anything(), 'fresh');
	expect(resolveUser).toHaveBeenCalledWith('rubius', expect.objectContaining({ maxAge: 30 }));
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(response.headers.has('etag')).toBe(false);
});

it('returns the wait time with uncached rate limit errors', async () => {
	vi.mocked(limitVisitor).mockRejectedValueOnce(new LimitError(23));
	const response = await request();
	expect(response.status).toBe(429);
	expect(response.headers.get('retry-after')).toBe('23');
	expect(response.headers.get('cache-control')).toBe('no-store');
	expect(await response.json()).toEqual({
		error: { status: 429, message: 'Too many requests, try again later' }
	});
});

it('answers revalidations with 304 before compressing, also for weak and listed tags', async () => {
	const body = JSON.stringify({ title: 'Rubius'.repeat(1000) });
	const read = (headers: Record<string, string>) =>
		publicText(new Request('https://example.org', { headers }), body, 'application/json', 300);

	const first = await read({ 'Accept-Encoding': 'gzip;q=0.8' });
	const tag = first.headers.get('etag')!;
	expect(first.headers.get('content-encoding')).toBe('gzip');
	expect(tag).toBe(etag(body).replace(/"$/, '-gzip"'));

	for (const match of [tag, `W/${tag}`, `"other", ${tag}`, '*']) {
		const again = await read({ 'Accept-Encoding': 'gzip', 'If-None-Match': match });
		expect(again.status).toBe(304);
		expect(again.body).toBeNull();
		expect(again.headers.get('etag')).toBe(tag);
		expect(again.headers.get('cache-control')).toBe('public, max-age=300');
		expect(again.headers.get('vary')).toBe('Accept-Encoding');
	}

	const plain = await read({ 'If-None-Match': tag });
	expect(plain.status).toBe(200);
	expect(plain.headers.get('etag')).toBe(etag(body));
});
