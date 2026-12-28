import type { StatementSync } from 'node:sqlite';

import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { config } from './config';

/** Each entry runs once, in order. Never edit one that was already released: add another */
const migrations = [
	`CREATE TABLE users (
		id TEXT PRIMARY KEY,
		login TEXT UNIQUE,
		name TEXT NOT NULL,
		color TEXT,
		avatar TEXT,
		updated_at INTEGER NOT NULL
	) STRICT;

	CREATE TABLE shares (
		id TEXT PRIMARY KEY,
		look TEXT NOT NULL,
		created_at INTEGER NOT NULL
	) STRICT;`,

	`CREATE TABLE former_logins (
		login TEXT PRIMARY KEY,
		user_id TEXT NOT NULL
	) STRICT;

	UPDATE shares SET look = json_remove(
		json_set(
			look,
			'$.userId', (SELECT id FROM users WHERE login = json_extract(look, '$.login')),
			'$.channelId', (SELECT id FROM users WHERE login = json_extract(look, '$.channel.login'))
		),
		'$.login',
		'$.channel'
	);`,

	`CREATE TABLE settings (
		name TEXT PRIMARY KEY,
		value TEXT NOT NULL
	) STRICT;`,

	`CREATE TABLE submissions (
		url TEXT PRIMARY KEY,
		version TEXT NOT NULL
	) STRICT;

	DROP TABLE settings;`
];

const state = globalThis as typeof globalThis & { __vanityDatabase?: DatabaseSync };

function open(): DatabaseSync {
	const path = resolve(process.cwd(), config.database.path);
	mkdirSync(dirname(path), { recursive: true });

	const database = new DatabaseSync(path);
	database.exec(
		'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 3000;'
	);

	const { user_version: version } = database.prepare('PRAGMA user_version').get() as {
		user_version: number;
	};

	for (let i = version; i < migrations.length; i++) {
		database.exec(`BEGIN; ${migrations[i]} PRAGMA user_version = ${i + 1}; COMMIT;`);
	}

	return database;
}

export function getDatabase(): DatabaseSync {
	return (state.__vanityDatabase ??= open());
}

const statements = new Map<string, StatementSync>();

/** Only use fixed SQL here. Runtime values belong in bound parameters */
export function statement(sql: string): StatementSync {
	let prepared = statements.get(sql);
	if (!prepared) {
		prepared = getDatabase().prepare(sql);
		statements.set(sql, prepared);
	}
	return prepared;
}
