import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const document = parse(readFileSync('src/lib/server/openapi.yml', 'utf8'));
const { paths } = document;

const routes = import.meta.glob<string>('/src/routes/{api,og}/**/+server.ts', {
	query: '?raw',
	import: 'default',
	eager: true
});

describe('openapi.yml', () => {
	it('documents every endpoint', () => {
		const existing = Object.entries(routes).flatMap(([file, code]) => {
			const path = file.slice('/src/routes'.length, -'/+server.ts'.length);
			return Array.from(
				code.matchAll(/export const (GET|POST|PUT|PATCH|DELETE)\b/g),
				([, method]) => `${method} ${path.replace(/\[(\w+)\]/g, '{$1}')}`
			);
		});
		const documented = Object.entries<object>(paths).flatMap(([path, methods]) =>
			Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`)
		);

		expect(documented.sort()).toEqual(existing.sort());
	});

	it('has no broken references', () => {
		for (const [, ref] of JSON.stringify(document).matchAll(/"\$ref":"([^"]+)"/g)) {
			expect(ref).toMatch(/^#\/components\//);
			expect(document).toHaveProperty(ref.slice(2).split('/'));
		}
	});
});
