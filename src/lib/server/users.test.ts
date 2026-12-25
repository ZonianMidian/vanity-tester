import type { UserIdentity } from '#lib/types/cosmetics.ts';

import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { fetchIdentities, fetchIdentity } from './twitch';
import { afterAll, expect, it, vi } from 'vitest';
import { resolveUser, findUsers } from './users';
import { getDatabase } from './database';
import { config } from './config';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

vi.mock('./redis', () => ({ getRedis: () => null }));
vi.mock('./logger', () => ({ log: { info: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
vi.mock('./twitch', () => ({ BATCH_SIZE: 100, fetchIdentities: vi.fn(), fetchIdentity: vi.fn() }));
vi.mock('./cache', () => ({
	profiles: {},
	cached: (_key: string, _profile: unknown, fetcher: () => unknown) => fetcher()
}));

const directory = mkdtempSync(join(tmpdir(), 'vanity-users-'));
const path = join(directory, 'users.sqlite');
const original = config.database.path;
config.database.path = path;

afterAll(() => {
	getDatabase().close();
	config.database.path = original;
	unlinkSync(path);
	rmdirSync(directory);
});

function identity(id: string, login: string) {
	return { id, login, name: login, color: null, avatar: null };
}

function twitchHas(...users: UserIdentity[]) {
	vi.mocked(fetchIdentity).mockImplementation(
		async (query) =>
			users.find((user) =>
				'id' in query ? user.id === query.id : user.login === query.login
			) ?? null
	);
}

const forget = () => getDatabase().exec('UPDATE users SET updated_at = 0');

it('follows who changes their login, and keeps the old one working', async () => {
	twitchHas(identity('20', 'rose'));
	await resolveUser('rose');

	const renamed = identity('20', 'violet');
	twitchHas(renamed);
	forget();
	expect(await resolveUser('rose')).toEqual(renamed);
	expect(await resolveUser('rose')).toEqual(renamed);
	expect(await resolveUser('violet')).toEqual(renamed);
	expect(await resolveUser('id:20')).toEqual(renamed);
});

it('gives a recycled login to its new owner', async () => {
	twitchHas(identity('40', 'lily'));
	await resolveUser('lily');

	const owner = identity('41', 'lily');
	const renamed = identity('40', 'iris');
	twitchHas(owner, renamed);
	forget();
	expect(await resolveUser('lily')).toEqual(owner);
	expect(await resolveUser('id:40')).toEqual(renamed);
});

it('finds many logins with one request, and none when they are known', async () => {
	vi.mocked(fetchIdentities).mockClear();
	const users = [identity('60', 'oak'), identity('61', 'elm')];
	vi.mocked(fetchIdentities).mockResolvedValueOnce(users);
	const found = await findUsers(['Oak', 'elm', 'oak', 'gone']);
	expect([...found.values()]).toEqual(users);
	expect(fetchIdentities).toHaveBeenCalledWith(['oak', 'elm', 'gone']);

	expect([...(await findUsers(['OAK', 'elm', 'oak'])).values()]).toEqual(users);
	expect(fetchIdentities).toHaveBeenCalledTimes(1);
	expect(await resolveUser('id:61')).toEqual(users[1]);
});

it('returns the SQLite copy on a failed refresh with no matching cache key', async () => {
	const user = identity('30', 'daisy');
	vi.mocked(fetchIdentity)
		.mockResolvedValueOnce(user)
		.mockRejectedValueOnce(new Error('offline'));
	await resolveUser('daisy');
	expect(await resolveUser('id:30', { maxAge: 0 })).toEqual(user);
	expect(fetchIdentity).toHaveBeenLastCalledWith({ id: '30' });
});
