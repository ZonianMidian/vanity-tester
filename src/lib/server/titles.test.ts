import { beforeAll, expect, it } from 'vitest';
import { translateTitle } from './titles';
import { loadAllLocales } from './i18n';

beforeAll(loadAllLocales);

it.each([
	['BetterTTV Pro (Tier 24)', 'BetterTTV Pro (Nivel 24)'],
	['7TV Subscriber - 1 Year, 9 Months', 'Suscriptor de 7TV - 1 Año y 9 Meses'],
	['7TV Subscriber - 6 Months, V2', 'Suscriptor de 7TV - 6 Meses, V2'],
	['Subscriber - 3 Years 9 Months', 'Suscriptor - 3 Años 9 Meses'],
	['CS2 Event Viewer (10 Hours)', 'CS2 Event Viewer (10 Horas)'],
	['1 month supporter', 'Supporter de 1 mes'],
	['Year 2', '2 Años'],
	['JilChat Month 1', 'JilChat 1 Mes'],
	['Chatlee New Year 2026', 'Chatlee New Year 2026']
])('only translates the duration of %s', (title, expected) => {
	expect(translateTitle(title, 'es')).toBe(expected);
	expect(translateTitle(title, 'en')).toBe(title);
});
