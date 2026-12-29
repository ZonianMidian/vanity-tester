import { readFileSync, existsSync } from 'node:fs';

const configPath = process.env.VANITY_TESTER_CONFIG ?? 'config.json';
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});
const server = { ...read('example_config.json').server, ...read(configPath).server };

process.env.HOST ??= server.host;
process.env.PORT ??= String(server.port);
if (server.origin) process.env.ORIGIN ??= server.origin;
process.env.BODY_SIZE_LIMIT ??= '16M';
if (server.addressHeader) process.env.ADDRESS_HEADER ??= server.addressHeader;

if (!existsSync('build/index.js')) {
	console.error('The website is not built yet. Run "pnpm build" first.');
	process.exit(1);
}

await import('./build/index.js');
