import { configuredOrigin } from './origin';
import { languageLinks } from '#lib/seo.ts';
import { statement } from './database';
import { requestOk } from './http';
import { PAGES } from './sitemap';
import { config } from './config';
import { log } from './logger';

/** Shared by Bing, Yandex, Seznam, Naver and others, one submission reaches them all */
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const RETRY_AFTER = 10 * 60 * 1000;
const MAX_QUEUE = 1000;

const KEY_FORMAT = /^[\w-]{8,128}$/;

/** `null` when IndexNow is off */
export const indexNowKey = (): string | null =>
	KEY_FORMAT.test(config.indexNow.key) ? config.indexNow.key : null;

/** URLs to submit, with the version of their content */
const queue = new Map<string, string>();
let running = false;
let pausedUntil = 0;

/** One by one, Bing asks not to send them in batches */
async function submitQueue(key: string, origin: string): Promise<void> {
	if (running || Date.now() < pausedUntil) return;
	running = true;

	let current: [string, string] | undefined;
	try {
		for (current of queue) {
			const [url, version] = current;
			const known = statement('SELECT version FROM submissions WHERE url = ?').get(url);
			if (known?.version !== version) {
				const query = new URLSearchParams({
					url,
					key,
					keyLocation: `${origin}/${key}.txt`
				});
				await requestOk('IndexNow', `${ENDPOINT}?${query}`);
				statement('INSERT OR REPLACE INTO submissions (url, version) VALUES (?, ?)').run(
					url,
					version
				);
				log.debug('IndexNow', `Submitted ${url}`);
			}
			queue.delete(url);
		}
	} catch (err) {
		pausedUntil = Date.now() + RETRY_AFTER;
		// To the end, so a URL that always fails does not hold the others
		if (current) {
			queue.delete(current[0]);
			queue.set(...current);
		}
		log.warn('IndexNow', 'Could not submit a page, trying again later', err);
	} finally {
		running = false;
	}
}

/** Tells search engines about a page in every language, once per version of its content */
export function submitPage(path: string, version = ''): void {
	const key = indexNowKey();
	const origin = configuredOrigin();
	if (!key || !origin) return;

	for (const { url } of languageLinks(origin + path)) {
		if (queue.size < MAX_QUEUE) queue.set(url, version);
	}
	void submitQueue(key, origin);
}

export function submitSitePages(): void {
	for (const path of PAGES) submitPage(path, __VERSION__);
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
