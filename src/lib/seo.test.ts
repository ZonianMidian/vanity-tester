import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadLocale } from '#lib/i18n/index.ts';
import { render } from 'svelte/server';
import { page } from '$app/state';

import Seo from '#lib/components/Seo.svelte';

vi.mock('$app/state', () => ({ page: {} }));

const origin = 'https://vanity.example';

beforeAll(() => loadLocale('en'));

function renderHead(path: string, title: string, data = {}, error: App.Error | null = null) {
	Object.assign(page, {
		url: new URL(path, origin),
		data: {
			origin,
			linkPreview: null,
			locale: 'en',
			locales: [{ code: 'en' }, { code: 'es' }],
			...data
		},
		status: error ? 404 : 200,
		error
	});
	return render(Seo, { props: { title } }).head;
}

function schemas(head: string) {
	const json = head.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1];
	expect(json).toBeDefined();
	expect(json).not.toContain('<');
	return JSON.parse(json!);
}

describe('page metadata', () => {
	it('counts a user in any chat as one page', () => {
		const head = renderHead('/user/ada?channel=CHAT&tracking=1', 'Ada', {
			user: { user: { id: '1', name: 'Ada', login: 'ada' } },
			channel: { channel: { login: 'chat', name: 'Chat' } }
		});
		const [, profile, trail] = schemas(head);
		const url = `${origin}/user/ada`;
		expect(head).toContain(`rel="canonical" href="${url}"`);
		expect(head).toContain(`og:url" content="${url}?channel=chat"`);
		expect(head).toContain(
			`embed" type="application/json" href="${origin}/og/embed/u/ada.json?c=chat&amp;hl=en"`
		);
		expect(profile).toMatchObject({
			'@type': 'ProfilePage',
			url,
			mainEntity: { '@type': 'Person', identifier: '1', sameAs: 'https://twitch.tv/ada' },
			primaryImageOfPage: {
				contentUrl: `${origin}/og/u/ada.png?c=chat`,
				encodingFormat: 'image/png',
				width: 1200,
				height: 630
			}
		});
		expect(trail['@type']).toBe('BreadcrumbList');
		expect(trail.name).toBe('Vanity Tester › Ada › Chat');
		expect(trail.itemListElement.map(({ item }: { item: string }) => item)).toEqual([
			`${origin}/`,
			url,
			`${url}?channel=chat`
		]);
	});

	it('names the site once in link previews', () => {
		const head = renderHead('/user/ada', 'Ada');
		expect(head).toContain('<title>Ada | Vanity Tester</title>');
		expect(head).toContain('og:title" content="Ada"');
		expect(head).toContain('og:site_name" content="Vanity Tester"');
	});

	it('gives each site the cards it accepts', () => {
		const url = `${origin}/og/s/abc`;
		const cards = (linkPreview: string | null) =>
			Array.from(
				renderHead('/s/abc', 'Ada', {
					shared: { id: 'abc' },
					movingPreview: true,
					linkPreview
				}).matchAll(/og:image" content="([^"]+)"/g),
				([, image]) => image
			);
		expect(cards(null)).toEqual([`${url}.gif`, `${url}.png`]);
		expect(cards('moving')).toEqual([`${url}.gif`]);
		expect(cards('small')).toEqual([`${url}.gif?small`]);
		expect(cards('still')).toEqual([`${url}.png`]);
		expect(renderHead('/', 'Vanity Tester')).toContain(`${origin}/og/default.gif`);
	});

	it('links every language and keeps the one of the address', () => {
		const head = renderHead('/user/ada?hl=es', 'Ada', {
			forcedLocale: 'es',
			user: { user: { id: '1', name: 'Ada', login: 'ada' } }
		});
		expect(head).toContain(`rel="canonical" href="${origin}/user/ada?hl=es"`);
		expect(head).toContain(`hreflang="es" href="${origin}/user/ada?hl=es"`);
		expect(head).toContain(`hreflang="en" href="${origin}/user/ada"`);
		expect(head).toContain(`hreflang="x-default" href="${origin}/user/ada"`);
	});

	it('escapes share names and keeps shared looks out of search results', () => {
		const title = '</script><script>alert(1)</script>';
		const head = renderHead('/s/abc', title, { shared: { id: 'abc' } });
		const [, share, trail] = schemas(head);
		expect(head).toContain('noindex, follow');
		expect(share['@type']).toBe('WebPage');
		expect(share.primaryImageOfPage.contentUrl).toBe(`${origin}/og/s/abc.png`);
		expect(trail.itemListElement[1].name).toBe(title);
	});
});
