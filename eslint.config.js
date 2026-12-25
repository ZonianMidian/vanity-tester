import { includeIgnoreFile, defineConfig } from 'eslint/config';
import perfectionist from 'eslint-plugin-perfectionist';
import { loadConfig } from '@sveltejs/load-config';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import { fileURLToPath } from 'node:url';
import ts from 'typescript-eslint';
import globals from 'globals';
import js from '@eslint/js';

const svelteConfig = (await loadConfig('./', { traverse: false }))?.config;

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url));
const byLength = { type: 'line-length', order: 'desc' };

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node }
		},
		rules: { 'no-undef': 'off' }
	},
	{
		files: ['**/*.{ts,js,svelte}'],
		plugins: { perfectionist },
		rules: {
			'perfectionist/sort-imports': [
				'error',
				{
					...byLength,
					groups: ['type-import', 'value-import', 'svelte-component'],
					customGroups: [
						{
							groupName: 'svelte-component',
							modifiers: ['value', 'default'],
							elementNamePattern: '\\.svelte$'
						}
					],
					newlinesBetween: 1,
					newlinesInside: 0,
					sortSideEffects: false
				}
			],
			'perfectionist/sort-named-imports': ['error', byLength],
			'perfectionist/sort-named-exports': ['error', byLength]
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser,
				svelteConfig
			}
		}
	}
);
