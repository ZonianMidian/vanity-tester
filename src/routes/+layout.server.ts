import type { LayoutServerLoad } from './$types';

import { supportedLocales, LANGUAGE_PARAM } from '#lib/i18n/index.ts';
import { chooseSupported } from '#lib/utils/locale.ts';
import { linkPreview } from '#lib/server/crawlers.ts';
import { getLocaleNames } from '#lib/server/i18n.ts';

export const load: LayoutServerLoad = ({ locals, url, request }) => ({
	locale: locals.locale,
	forcedLocale: chooseSupported(url.searchParams.get(LANGUAGE_PARAM), supportedLocales),
	theme: locals.theme,
	origin: locals.origin,
	linkPreview: linkPreview(request),
	locales: getLocaleNames()
});
