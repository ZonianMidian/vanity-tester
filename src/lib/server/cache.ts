import { getRedis } from './redis';
import { config } from './config';
import { log } from './logger';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface CacheProfile {
	/** Seconds after which a copy is refreshed in the background while it is still served */
	staleAfter: number;
	/** Seconds after which a copy is only served if the source fails */
	expireAfter: number;
	/** Seconds the copy is kept, so there is something to show when the source is down */
	keepFor: number;
	/** Seconds a copy lives in the memory of this process before asking Redis again */
	memory: number;
}

export const profiles = {
	globals: {
		staleAfter: config.cache.globals,
		expireAfter: 30 * DAY,
		keepFor: 30 * DAY,
		memory: 5 * MINUTE
	},
	user: { staleAfter: config.cache.users, expireAfter: DAY, keepFor: 7 * DAY, memory: 15 },
	lookup: { staleAfter: MINUTE, expireAfter: 5 * MINUTE, keepFor: 5 * MINUTE, memory: 15 }
} satisfies Record<string, CacheProfile>;

interface Entry<T> {
	v: T;
	t: number;
}

export interface CacheOptions {
	maxAge?: number;
	deadline?: number;
}

const RETRY_DELAY = 30 * 1000;
const MAX_RETRY_DELAY = 10 * RETRY_DELAY;
const MEMORY_LIMIT = 2000;

const memory = new Map<string, { entry: Entry<unknown>; seen: number }>();
const inflight = new Map<string, Promise<unknown>>();
const failures = new Map<string, { until: number; delay: number; error: unknown }>();

function remember(key: string, entry: Entry<unknown>): void {
	memory.delete(key);
	memory.set(key, { entry, seen: Date.now() });

	if (memory.size > MEMORY_LIMIT) {
		memory.delete(memory.keys().next().value as string);
	}
}

async function read<T>(key: string, profile: CacheProfile): Promise<Entry<T> | null> {
	const redis = getRedis();
	const local = memory.get(key) as { entry: Entry<T>; seen: number } | undefined;

	if (local && (!redis || Date.now() - local.seen < profile.memory * 1000)) return local.entry;
	if (!redis) return null;

	try {
		const raw = await redis.get(key);
		if (!raw) {
			memory.delete(key);
			return null;
		}

		const entry = JSON.parse(raw) as Entry<T>;
		remember(key, entry);
		return entry;
	} catch (err) {
		log.warn('Cache', `Could not read "${key}"`, err);
		return local?.entry ?? null;
	}
}

async function write<T>(key: string, entry: Entry<T>, ttl: number): Promise<void> {
	remember(key, entry);

	try {
		await getRedis()?.set(key, JSON.stringify(entry), 'EX', ttl);
	} catch (err) {
		log.warn('Cache', `Could not store "${key}"`, err);
	}
}

function refresh<T>(key: string, profile: CacheProfile, fetcher: () => Promise<T>): Promise<T> {
	const pending = inflight.get(key);
	if (pending) return pending as Promise<T>;

	const failure = failures.get(key);
	if (failure && failure.until > Date.now()) return Promise.reject(failure.error);

	const started = Date.now();
	const task = fetcher()
		.then(async (value) => {
			failures.delete(key);
			await write(key, { v: value, t: Date.now() }, profile.keepFor);
			log.debug('Cache', `Fetched "${key}" in ${Date.now() - started}ms`);

			return value;
		})
		.catch((error) => {
			if (failures.size > MEMORY_LIMIT) failures.clear();
			const delay = failure ? Math.min(failure.delay * 2, MAX_RETRY_DELAY) : RETRY_DELAY;
			failures.set(key, { until: Date.now() + delay, delay, error });
			throw error;
		})
		.finally(() => inflight.delete(key));

	inflight.set(key, task);
	return task;
}

function withDeadline<T>(key: string, task: Promise<T>, deadline: number): Promise<T> {
	let timer: ReturnType<typeof setTimeout>;

	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(
			() => reject(new Error(`"${key}" took longer than ${deadline}ms`)),
			deadline
		);
	});

	return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
}

/** On timeout or failure, serve the last cached copy even if it expired */
export async function cached<T>(
	key: string,
	profile: CacheProfile,
	fetcher: () => Promise<T>,
	{ maxAge = Infinity, deadline = config.providers.deadline }: CacheOptions = {}
): Promise<T> {
	const entry = await read<T>(key, profile);
	const age = entry ? (Date.now() - entry.t) / 1000 : Infinity;

	if (entry && maxAge === Infinity && inflight.has(key)) return entry.v;
	if (entry && age < Math.min(profile.expireAfter, maxAge)) {
		if (age >= profile.staleAfter) {
			refresh(key, profile, fetcher).catch((err) =>
				log.debug('Cache', `Could not refresh "${key}", serving the previous copy`, err)
			);
		}

		return entry.v;
	}

	try {
		return await withDeadline(key, refresh(key, profile, fetcher), deadline);
	} catch (err) {
		if (!entry) throw err;

		log.warn('Cache', `Could not fetch "${key}", serving an old copy`, err);
		return entry.v;
	}
}

/** The stored copy, however old, without fetching */
export async function peek<T>(key: string, profile: CacheProfile): Promise<T | null> {
	return (await read<T>(key, profile))?.v ?? null;
}

/** Changes the stored copy in place, keeping its age. `change` returns whether it changed */
export async function revise<T>(
	key: string,
	profile: CacheProfile,
	change: (value: T) => boolean
): Promise<void> {
	const entry = await read<T>(key, profile);
	if (entry && change(entry.v)) await write(key, entry, profile.keepFor);
}

interface Shared<T> {
	get(): Promise<T>;
	/** Catalogs refresh the source directly because their results are already cached */
	renew(): Promise<T>;
}

/** Share one global cache entry across a provider's endpoints */
export function shared<T>(key: string, fetcher: () => Promise<T>): Shared<T> {
	return {
		get: () => cached(key, profiles.globals, fetcher),
		renew: () => refresh(key, profiles.globals, fetcher)
	};
}
