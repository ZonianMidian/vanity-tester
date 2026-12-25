import { defaultLocale } from '#lib/i18n/index.ts';
import { createTranslator } from './i18n';

const SUBSCRIBER = /^(?:(\w+) )?Subscriber - (?=\d)/;
const ENHANCER = /^(\d{1,3} months?) supporter$/;
const TIER = /^(.+) \(Tier (\d{1,3})\)$/;
const DURATION = /\b\d{1,3} (?:hour|month|year)s?\b(?:, \d+ months?\b)?/gi;

/** Capitalizes the translated units the source capitalizes, as in "1 Month" -> "1 Mes" */
function formatDuration(text: string, locale: string): string {
	const parts = [...text.matchAll(/(\d+) (hour|month|year)/gi)];
	const capitalized = new Set(
		parts
			.filter(([, , unit]) => unit[0] !== unit[0].toLowerCase())
			.map(([, , unit]) => unit.toLowerCase())
	);
	const duration = Object.fromEntries(
		parts.map(([, amount, unit]) => [`${unit.toLowerCase()}s`, Number(amount)])
	);

	return new Intl.DurationFormat(locale, { style: 'long' })
		.formatToParts(duration)
		.map(({ type, unit, value }) =>
			type === 'unit' && unit && capitalized.has(unit)
				? value.charAt(0).toLocaleUpperCase(locale) + value.slice(1)
				: value
		)
		.join('');
}

export function translateTitle(title: string, locale: string): string {
	if (locale === defaultLocale) return title;

	const { t } = createTranslator(locale);
	const enhancer = ENHANCER.exec(title);
	if (enhancer) {
		return t('badge.enhancer_supporter', { duration: formatDuration(enhancer[1], locale) });
	}

	const tier = TIER.exec(title);
	if (tier) return t('badge.tier', { name: tier[1], tier: Number(tier[2]) });

	const translated = title
		.replace(/\b(Month|Year) (\d{1,2})$/, '$2 $1')
		.replace(DURATION, (text) => formatDuration(text, locale));
	const match = SUBSCRIBER.exec(title);
	if (!match) return translated;

	const [, provider] = match;
	const duration = translated.replace(SUBSCRIBER, '');

	return `${t(provider === '7TV' ? 'badge.stv_subscriber' : 'badge.subscriber')} - ${duration}`;
}
