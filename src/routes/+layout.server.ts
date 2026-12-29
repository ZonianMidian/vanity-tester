import type { LayoutServerLoad } from './$types';

import { supportedLocales, LANGUAGE_PARAM } from '#lib/i18n/index.ts';
import { readPreferences } from '#lib/tools/preferences.svelte.ts';
import { chooseSupported } from '#lib/utils/locale.ts';
import { linkPreview } from '#lib/server/crawlers.ts';
import { getLocaleNames } from '#lib/server/i18n.ts';
import { config } from '#lib/server/config.ts';

const uploader = new URL(config.uploads.url).origin;

export const load: LayoutServerLoad = ({ cookies, locals, url, request }) => ({
	locale: locals.locale,
	forcedLocale: chooseSupported(url.searchParams.get(LANGUAGE_PARAM), supportedLocales),
	theme: locals.theme,
	origin: locals.origin,
	uploader,
	linkPreview: linkPreview(request),
	locales: getLocaleNames(),
	preferences: readPreferences((name) => cookies.get(name))
});
