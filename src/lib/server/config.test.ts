import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import example from '../../../example_config.json';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'config-'));

async function load(contents?: unknown) {
	const path = join(directory, `${Math.random()}.json`);
	if (contents !== undefined) writeFileSync(path, JSON.stringify(contents));
	vi.stubEnv('VANITY_TESTER_CONFIG', path);
	vi.spyOn(console, 'warn').mockImplementation(() => {});
	vi.resetModules();
	return (await import('./config.ts')).config;
}

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

process.on('exit', () => rmSync(directory, { force: true, recursive: true }));

describe('config', () => {
	it('fills every omitted key from example_config.json', async () => {
		const config = await load({ limits: { api: 5 }, server: { port: 1234 } });

		expect(config.limits).toEqual({ ...example.limits, api: 5 });
		expect(config.server).toEqual({ ...example.server, port: 1234 });
		expect(config.http).toEqual(example.http);
		expect(config.http.userAgent).not.toBe('');
	});

	it('rejects values of the wrong type', async () => {
		await expect(load({ limits: { api: '5' } })).rejects.toThrow('limits.api');
	});
});
