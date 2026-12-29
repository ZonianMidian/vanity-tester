import { readFileSync, existsSync } from 'node:fs';
import example from '../../../example_config.json';
import { resolve } from 'node:path';

export interface AppConfig {
	server: {
		host: string;
		port: number;
		origin: string;
		addressHeader: string;
	};
	redis: {
		enabled: boolean;
		host: string;
		port: number;
		username: string;
		password: string;
		db: number;
		tls: boolean;
		keyPrefix: string;
	};
	database: {
		path: string;
	};
	cache: {
		globals: number;
		users: number;
		identities: number;
	};
	http: {
		timeout: number;
		userAgent: string;
	};
	providers: {
		deadline: number;
		disabled: string[];
	};
	twitch: {
		clientId: string;
	};
	uploads: {
		url: string;
	};
	limits: {
		api: number;
		shares: number;
		uploads: number;
		fresh: number;
		previews: number;
	};
	indexNow: {
		/** Empty turns the submissions off */
		key: string;
	};
	analytics: {
		script: string;
		websiteId: string;
	};
	log: {
		level: 'debug' | 'info' | 'warn' | 'error';
		slowRequest: number;
	};
}

// Bundled into the build, so the app runs without any config file
const defaults = example as AppConfig;

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const kindOf = (value: unknown): string => (Array.isArray(value) ? 'array' : typeof value);

function merge<T>(base: T, override: unknown, path = ''): T {
	if (!isPlainObject(base) || !isPlainObject(override)) return base;

	const result: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(override)) {
		const location = path ? `${path}.${key}` : key;

		if (!(key in base)) continue;

		const current = base[key];
		if (isPlainObject(current)) {
			result[key] = merge(current, value, location);
		} else if (kindOf(value) === kindOf(current)) {
			result[key] = value;
		} else {
			throw new Error(`"${location}" must be of type ${kindOf(current)}`);
		}
	}

	return result as T;
}

function loadConfig(): AppConfig {
	const path = resolve(process.cwd(), process.env.VANITY_TESTER_CONFIG ?? 'config.json');

	if (!existsSync(path)) {
		console.warn(`[Config] ${path} not found, using the defaults from example_config.json.`);
		return defaults;
	}

	try {
		return merge(defaults, JSON.parse(readFileSync(path, 'utf8')));
	} catch (err) {
		throw new Error(`[Config] Could not load ${path}: ${(err as Error).message}`, {
			cause: err
		});
	}
}

export const config: AppConfig = loadConfig();
