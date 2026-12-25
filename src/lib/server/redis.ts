import { building } from '$app/env';
import { config } from './config';
import { Redis } from 'ioredis';
import { log } from './logger';

const state = globalThis as typeof globalThis & {
	__vanityRedis?: { client: Redis; warned: boolean };
};

function connect(): Redis {
	const { host, port, username, password, db, tls, keyPrefix } = config.redis;

	const client = new Redis({
		host,
		port,
		db,
		keyPrefix,
		username: username || undefined,
		password: password || undefined,
		tls: tls ? {} : undefined,
		connectTimeout: 5000,
		enableOfflineQueue: false,
		maxRetriesPerRequest: 1,
		retryStrategy: (attempt) => Math.min(attempt * 500, 15000)
	});

	client.on('error', (err: Error) => {
		const current = state.__vanityRedis;
		if (current && !current.warned) {
			current.warned = true;
			log.warn(
				'Redis',
				`Unavailable (${err.message || err.name}). Using the in-memory cache until it reconnects.`
			);
		}
	});

	client.on('ready', () => {
		if (state.__vanityRedis) state.__vanityRedis.warned = false;
		log.info('Redis', `Connected to ${host}:${port}`);
	});

	return client;
}

function client(): Redis | null {
	if (building || !config.redis.enabled) return null;

	state.__vanityRedis ??= { client: connect(), warned: false };
	return state.__vanityRedis.client;
}

export function getRedis(): Redis | null {
	const redis = client();
	return redis?.status === 'ready' ? redis : null;
}

/** Waits for the first connection, but no longer than `timeout` ms */
export function redisReady(timeout = 3000): Promise<void> {
	const redis = client();
	if (!redis || redis.status === 'ready') return Promise.resolve();

	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			redis.off('ready', done);
			resolve();
		};
		const timer = setTimeout(done, timeout);
		redis.once('ready', done);
	});
}
