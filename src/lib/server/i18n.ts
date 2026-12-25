import type { ServerLoadEvent } from '@sveltejs/kit';

import {
	supportedLocales,
	LANGUAGE_PARAM,
	defaultLocale,
	resolveLocale,
	loadLocale
} from '#lib/i18n/index.ts';
import { unwrapFunctionStore, format, number } from 'svelte-i18n';

const $format = unwrapFunctionStore(format);
const $number = unwrapFunctionStore(number);

type Values = Record<string, string | number>;

interface Translator {
	t(key: string, values?: Values): string;
	number(value: number): string;
	months(amount: number): string;
}

export function createTranslator(locale: string): Translator {
	return {
		t: (key, values) => $format(key, { locale, values, default: key }),
		number: (value) => $number(value, { locale }),
		months(amount) {
			const inYears = amount >= 12 && amount % 6 === 0;

			return $number(inYears ? amount / 12 : amount, {
				locale,
				style: 'unit',
				unit: inYears ? 'year' : 'month',
				unitDisplay: 'long'
			});
		}
	};
}

/** Reads the parameter too, so the page loads again when it changes */
export const pageLocale = ({ locals, url }: Pick<ServerLoadEvent, 'locals' | 'url'>): string =>
	resolveLocale(url.searchParams.get(LANGUAGE_PARAM), locals.locale);

let ready: Promise<unknown> | null = null;

export function loadAllLocales(): Promise<unknown> {
	ready ??= Promise.all(supportedLocales.map(loadLocale));
	return ready;
}

export function getLocaleNames(): { code: string; language: string }[] {
	return supportedLocales
		.map((code) => ({ code, language: $format('language', { locale: code, default: code }) }))
		.sort((a, b) => a.language.localeCompare(b.language, defaultLocale));
}
