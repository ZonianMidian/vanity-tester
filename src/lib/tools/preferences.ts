import { LANGUAGE_PARAM, loadLocale } from '#lib/i18n/index.ts';
import { refreshAll, goto } from '$app/navigation';
import { writeCookie } from './cookies';
import { locale } from 'svelte-i18n';

export async function setLocale(code: string): Promise<void> {
	writeCookie('locale', code);

	await loadLocale(code);
	await locale.set(code);

	const url = new URL(location.href);
	if (!url.searchParams.has(LANGUAGE_PARAM)) return refreshAll();

	// It would win over the choice
	url.searchParams.delete(LANGUAGE_PARAM);
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	await goto(url, { replace: true, reset: false, refreshAll: true });
}
