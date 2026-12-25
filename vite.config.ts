import { readFileSync, existsSync } from 'node:fs';
import { sveltekit } from '@sveltejs/kit/vite';
import { execSync } from 'node:child_process';
import adapter from '@sveltejs/adapter-node';
import { defineConfig } from 'vitest/config';
import tailwindcss from '@tailwindcss/vite';

const configPath = process.env.VANITY_TESTER_CONFIG ?? 'config.json';
const read = (path: string) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});
const { port } = { ...read('example_config.json').server, ...read(configPath).server } as {
	port: number;
};

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

function currentCommit(): string | null {
	try {
		return execSync('git rev-parse HEAD', {
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
	} catch {
		return null;
	}
}

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter()
		})
	],
	define: {
		__VERSION__: JSON.stringify(version),
		__COMMIT__: JSON.stringify(currentCommit())
	},
	preview: { port },
	server: { port },
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
