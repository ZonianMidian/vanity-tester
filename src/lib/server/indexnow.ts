import { configuredOrigin } from './origin';
import { languageLinks } from '#lib/seo.ts';
import { statement } from './database';
import { requestOk } from './http';
import { PAGES } from './sitemap';
import { config } from './config';
import { log } from './logger';

/** Shared by Bing, Yandex, Seznam, Naver and others, one submission reaches them all */
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const SETTING = 'indexnow';

const KEY_FORMAT = /^[\w-]{8,128}$/;

/** `null` when IndexNow is off */
export const indexNowKey = (): string | null =>
	KEY_FORMAT.test(config.indexNow.key) ? config.indexNow.key : null;

/** Tells search engines about the pages in every language, once per version of the site */
export async function submitPages(): Promise<void> {
	const key = indexNowKey();
	const origin = configuredOrigin();
	if (!key || !origin) return;

	const release = `${origin} ${__VERSION__}`;
	const last = statement('SELECT value FROM settings WHERE name = ?').get(SETTING);
	if (last?.value === release) return;

	const links = PAGES.flatMap((path) => languageLinks(origin + path));
	const urls = [...new Set(links.map(({ url }) => url))];
	try {
		await requestOk('IndexNow', ENDPOINT, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json; charset=utf-8' },
			body: JSON.stringify({
				host: new URL(origin).host,
				key,
				keyLocation: `${origin}/${key}.txt`,
				urlList: urls
			})
		});
	} catch (err) {
		log.warn('IndexNow', 'Could not submit the pages, trying again in an hour', err);
		return;
	}

	statement('INSERT OR REPLACE INTO settings (name, value) VALUES (?, ?)').run(SETTING, release);
	log.info('IndexNow', `Submitted ${urls.length} pages`);
}

/** Says once why a key that was set does nothing */
export function checkIndexNow(): void {
	if (!config.indexNow.key) return;
	if (!indexNowKey()) {
		log.warn('IndexNow', '"indexNow.key" needs 8 to 128 letters, digits or dashes');
	} else if (!configuredOrigin()) {
		log.warn('IndexNow', '"indexNow.key" needs "server.origin" to build the page URLs');
	}
}
