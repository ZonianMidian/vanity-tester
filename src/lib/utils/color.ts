import { rgbChannels, parseColor } from '#lib/cosmetics.ts';

export interface Hsv {
	hue: number;
	saturation: number;
	value: number;
}

export const formats = ['hex', 'rgb', 'hsl'] as const;
export type Format = (typeof formats)[number];

export function toHsv(hex: string): Hsv {
	const [red, green, blue] = rgbChannels(hex).map((channel) => channel / 255);
	const value = Math.max(red, green, blue);
	const range = value - Math.min(red, green, blue);

	let sector = 0;
	if (range && value === red) sector = ((green - blue) / range + 6) % 6;
	else if (range && value === green) sector = (blue - red) / range + 2;
	else if (range) sector = (red - green) / range + 4;

	return { hue: sector * 60, saturation: value && range / value, value };
}

export function toHex({ hue, saturation, value }: Hsv): string {
	const channel = (offset: number) => {
		const position = (offset + hue / 60) % 6;
		const amount = Math.max(0, Math.min(position, 4 - position, 1));
		return Math.round(255 * value * (1 - saturation * amount));
	};

	return `#${[5, 3, 1]
		.map((offset) => channel(offset).toString(16).padStart(2, '0'))
		.join('')
		.toUpperCase()}`;
}

export function formatColor(hex: string, format: Format): string {
	if (format === 'hex') return hex;
	if (format === 'rgb') return `rgb(${rgbChannels(hex).join(', ')})`;

	const { hue, saturation, value } = toHsv(hex);
	const lightness = value * (1 - saturation / 2);
	const limit = Math.min(lightness, 1 - lightness);
	const percent = [limit && (value - lightness) / limit, lightness].map(
		(part) => `${Math.round(part * 100)}%`
	);

	return `hsl(${[Math.round(hue), ...percent].join(', ')})`;
}

export function readColor(text: string): string | null {
	const [, format, values] = text.trim().match(/^(rgb|hsl)a?\((.+)\)$/i) ?? [];
	if (!format) return parseColor(text);

	const numbers = values.match(/[\d.]+/g)?.map(Number) ?? [];
	if (numbers.length < 3 || numbers.some(Number.isNaN)) return null;

	if (format.toLowerCase() === 'rgb') {
		const hex = numbers
			.slice(0, 3)
			.map((channel) => Math.min(255, Math.round(channel)).toString(16).padStart(2, '0'));
		return parseColor(hex.join(''));
	}

	const [hue, saturation, lightness] = [
		numbers[0] % 360,
		...numbers.slice(1, 3).map((percent) => Math.min(100, percent) / 100)
	];
	const value = lightness + saturation * Math.min(lightness, 1 - lightness);
	return toHex({ hue, saturation: value && 2 * (1 - lightness / value), value });
}
