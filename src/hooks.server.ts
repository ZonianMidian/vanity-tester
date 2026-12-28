import type { HandleServerError, ServerInit, Handle } from '@sveltejs/kit/hooks';

import { LANGUAGE_PARAM, defaultLocale, resolveLocale } from '#lib/i18n/index.ts';
import { submitSitePages, checkIndexNow } from '#lib/server/indexnow.ts';
import { refreshCatalogs, getCatalog } from '#lib/server/cosmetics.ts';
import { readPreferences } from '#lib/tools/preferences.svelte.ts';
import { parseAcceptLanguage } from '#lib/utils/locale.ts';
import { motionAttribute } from '#lib/tools/motion.ts';
import { linkPreview } from '#lib/server/crawlers.ts';
import { publicOrigin } from '#lib/server/origin.ts';
import { loadAllLocales } from '#lib/server/i18n.ts';
import { redisReady } from '#lib/server/redis.ts';
import { parseTheme } from '#lib/tools/theme.ts';
import { config } from '#lib/server/config.ts';
import { log } from '#lib/server/logger.ts';

const escapeAttribute = (value: string): string =>
	value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const { script, websiteId } = config.analytics;
const analytics =
	script && websiteId
		? `<script defer src="${escapeAttribute(script)}" data-website-id="${escapeAttribute(websiteId)}"></script>`
		: '';

const MINUTE = 60 * 1000;

/** Link previews only read the head, and the body is a hundred times bigger */
const withoutBody = (html: string): string => html.replace(/<body[\s\S]*<\/body>/, '<body></body>');

export const init: ServerInit = async () => {
	await Promise.all([loadAllLocales(), redisReady()]);

	refreshCatalogs({ maxAge: 0 })
		.then(() => getCatalog())
		.then(({ providers }) => log.info('Server', `${providers.length} providers ready`));
	setInterval(() => refreshCatalogs(), MINUTE).unref();

	checkIndexNow();
	// IndexNow opens the site to check the key, so it has to be running
	setTimeout(submitSitePages, MINUTE).unref();
	setInterval(submitSitePages, 60 * MINUTE).unref();
};

export const handle: Handle = async ({ event, resolve }) => {
	const locale = event.route.id?.startsWith('/old')
		? defaultLocale
		: resolveLocale(
				event.url.searchParams.get(LANGUAGE_PARAM),
				event.cookies.get('locale'),
				...parseAcceptLanguage(event.request.headers.get('accept-language'))
			);
	const theme = parseTheme(event.cookies.get('theme'));
	const { motion } = readPreferences((name) => event.cookies.get(name));

	event.locals.locale = locale;
	event.locals.theme = theme;
	event.locals.origin = publicOrigin(event.url);
	const headOnly = linkPreview(event.request) !== null;

	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			(headOnly ? withoutBody(html) : html)
				.replace('%lang%', locale)
				.replace('%theme%', theme ? `data-theme="${theme}"` : '')
				.replace('%motion%', motionAttribute(motion))
				.replace('%analytics%', () => analytics)
	});

	if (response.headers.get('content-type')?.startsWith('text/html')) {
		response.headers.set('Content-Language', locale);
		response.headers.append('Vary', 'Accept-Language, Cookie');
	}

	// A cache in between could give it to everyone
	if (headOnly) response.headers.set('Cache-Control', 'private, no-store');

	if (event.isDataRequest || event.url.pathname.startsWith('/api/')) {
		response.headers.set('X-Robots-Tag', 'noindex');
	}

	return response;
};

export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind === 'unknown') {
		log.error('Server', `${event.request.method} ${event.url.pathname} failed`, error);
	}
};
