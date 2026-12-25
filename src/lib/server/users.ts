import type { UserIdentity } from '#lib/types/cosmetics.ts';
import type { UserQuery } from './twitch';

import { fetchIdentities, fetchIdentity, BATCH_SIZE } from './twitch';
import { getDatabase, statement } from './database';
import { profiles, cached } from './cache';
import { RequestError } from './http';
import { config } from './config';
import { log } from './logger';

const STALE_AGE = 24 * 60 * 60;

interface UserRow extends UserIdentity {
	updated_at: number;
}

function readUser(query: UserQuery): UserRow | null {
	const [column, value] = 'id' in query ? ['id', query.id] : ['login', query.login];

	return (statement(`SELECT * FROM users WHERE ${column} = ?`).get(value) ??
		null) as unknown as UserRow | null;
}

function saveUser({ id, login, name, color, avatar }: UserIdentity): void {
	const previous = readUser({ id })?.login;

	if (previous && previous !== login) {
		log.info('Users', `${previous} is now ${login}`);
		statement('INSERT OR REPLACE INTO former_logins (login, user_id) VALUES (?, ?)').run(
			previous,
			id
		);
	}

	statement('UPDATE users SET login = NULL WHERE login = ? AND id <> ?').run(login, id);
	statement(
		`INSERT INTO users (id, login, name, color, avatar, updated_at)
			VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT (id) DO UPDATE SET
				login = excluded.login,
				name = excluded.name,
				color = excluded.color,
				avatar = excluded.avatar,
				updated_at = excluded.updated_at`
	).run(id, login, name, color, avatar, Date.now());
}

function saveUsers(users: UserIdentity[]): void {
	if (!users.length) return;
	const database = getDatabase();
	database.exec('BEGIN IMMEDIATE');
	try {
		for (const user of users) saveUser(user);
		database.exec('COMMIT');
	} catch (err) {
		database.exec('ROLLBACK');
		throw err;
	}
}

function readFormerOwner(login: string): string | null {
	const row = statement('SELECT user_id FROM former_logins WHERE login = ?').get(login) as
		{ user_id: string } | undefined;

	return row?.user_id ?? null;
}

const ageOf = ({ updated_at }: UserRow): number => (Date.now() - updated_at) / 1000;

function toIdentity({ id, login, name, color, avatar }: UserRow): UserIdentity {
	return { id, login, name, color, avatar };
}

/** Accepts a login (`zonianmidian`) or an ID with its prefix (`id:475748597`) */
function parseUser(value: string): UserQuery {
	const text = value.trim().toLowerCase();

	const id = text.match(/^id:(\d{1,20})$/)?.[1];
	if (id) return { id };

	const login = text.replace(/^@/, '');
	if (!/^\w{1,25}$/.test(login)) throw new RequestError(400, 'error.username');

	return { login };
}

interface UserOptions {
	maxAge?: number;
}

async function lookup(query: UserQuery, options: UserOptions): Promise<UserIdentity | null> {
	const [kind, key] = Object.entries(query)[0];
	const user = await cached(
		`lookup:${kind}:${key}`,
		profiles.lookup,
		() => fetchIdentity(query),
		options
	);

	if (user) saveUsers([user]);
	return user;
}

/** Look up the ID first because Twitch logins can change hands */
async function findUser(
	query: UserQuery,
	options: UserOptions,
	storedId?: string
): Promise<UserIdentity> {
	const id = 'id' in query ? query.id : storedId;
	const known = id ? await lookup({ id }, options) : null;

	if ('id' in query) {
		if (known) return known;
	} else {
		if (known?.login === query.login) return known;

		const owner = await lookup(query, options);
		if (owner) return owner;

		const former = readFormerOwner(query.login);
		if (former) return resolveUser(`id:${former}`, options);
	}

	throw new RequestError(404, 'error.user_not_found');
}

/** Former logins still resolve to their last known owner until someone claims them */
export async function resolveUser(value: string, options: UserOptions = {}): Promise<UserIdentity> {
	const query = parseUser(value);
	const known = readUser(query);
	const age = known?.login ? ageOf(known) : Infinity;

	if (known && age < (options.maxAge ?? config.cache.identities)) return toIdentity(known);

	const task = findUser(query, options, known?.id);

	if (known && options.maxAge === undefined && age < STALE_AGE) {
		task.catch((err) => log.debug('Users', `Could not update "${value}"`, err));
		return toIdentity(known);
	}

	try {
		return await task;
	} catch (err) {
		if (err instanceof RequestError || !known?.login) throw err;

		log.warn('Users', `Could not update "${value}", using the stored copy`, err);
		return toIdentity(known);
	}
}

/** Resolve provider logins in batches, omitting unknown users */
export async function findUsers(logins: string[]): Promise<Map<string, UserIdentity>> {
	const found = new Map<string, UserIdentity>();
	const names = [...new Set(logins.map((login) => login.toLowerCase()))];
	if (!names.length) return found;

	const recent = statement(`SELECT users.* FROM json_each(?) AS names
		JOIN users ON users.login = names.value
		WHERE updated_at > ? ORDER BY names.key`);
	const cutoff = Date.now() - STALE_AGE * 1000;
	for (let offset = 0; offset < names.length; offset += BATCH_SIZE) {
		const batch = names.slice(offset, offset + BATCH_SIZE);
		const rows = recent.all(JSON.stringify(batch), cutoff) as unknown as UserRow[];
		for (const row of rows) found.set(row.login, toIdentity(row));
	}

	const missing = names.filter((login) => !found.has(login));
	for (let offset = 0; offset < missing.length; offset += BATCH_SIZE) {
		const users = await fetchIdentities(missing.slice(offset, offset + BATCH_SIZE));
		saveUsers(users);
		for (const user of users) found.set(user.login, user);
	}

	return found;
}
