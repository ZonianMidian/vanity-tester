import type { HandleServerError, ServerInit, Handle } from '@sveltejs/kit/hooks';

import { LANGUAGE_PARAM, defaultLocale, resolveLocale } from '#lib/i18n/index.ts';
import { refreshCatalogs, getCatalog } from '#lib/server/cosmetics.ts';
import { readPreferences } from '#lib/tools/preferences.svelte.ts';
import { parseAcceptLanguage } from '#lib/utils/locale.ts';
import { motionAttribute } from '#lib/tools/motion.ts';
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

const REFRESH_INTERVAL = 60 * 1000;

export const init: ServerInit = async () => {
	await Promise.all([loadAllLocales(), redisReady()]);

	refreshCatalogs({ maxAge: 0 })
		.then(() => getCatalog())
		.then(({ providers }) => log.info('Server', `${providers.length} providers ready`));
	setInterval(() => refreshCatalogs(), REFRESH_INTERVAL).unref();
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

	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('%lang%', locale)
				.replace('%theme%', theme ? `data-theme="${theme}"` : '')
				.replace('%motion%', motionAttribute(motion))
				.replace('%analytics%', () => analytics)
	});

	if (response.headers.get('content-type')?.startsWith('text/html')) {
		response.headers.set('Content-Language', locale);
		response.headers.append('Vary', 'Accept-Language, Cookie');
	}

	return response;
};

export const handleError: HandleServerError = ({ kind, error, event }) => {
	if (kind === 'unknown') {
		log.error('Server', `${event.request.method} ${event.url.pathname} failed`, error);
	}
};
