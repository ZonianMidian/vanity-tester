import { rgbChannels } from '#lib/cosmetics.ts';

/** The backgrounds Twitch checks against, whatever the real one is */
const backgrounds = { light: [250, 249, 250], dark: [15, 14, 17] };
const MIN_CONTRAST = 4.5;
const MAX_STEPS = 51;
/** What Twitch shows on dark for colors that are almost black */
const NEARLY_BLACK = 36;
const BLACK_REPLACEMENT = '#7A7A7A';

const WHITE = [95.047, 100, 108.883];

/** https://www.w3.org/TR/WCAG20/#relativeluminancedef */
function luminance(rgb: number[]): number {
	const [red, green, blue] = rgb.map((value) => {
		const ratio = value / 255;
		return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(a: number[], b: number[]): number {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
	return (light + 0.05) / (dark + 0.05);
}

function toLab(rgb: number[]): number[] {
	const [r, g, b] = rgb.map((value) => {
		const ratio = value / 255;
		return 100 * (ratio > 0.04045 ? ((ratio + 0.055) / 1.055) ** 2.4 : ratio / 12.92);
	});
	const [x, y, z] = [
		0.4124 * r + 0.3576 * g + 0.1805 * b,
		0.2126 * r + 0.7152 * g + 0.0722 * b,
		0.0193 * r + 0.1192 * g + 0.9505 * b
	].map((value, i) => {
		const ratio = value / WHITE[i];
		return ratio > 0.008856 ? Math.cbrt(ratio) : 7.787 * ratio + 16 / 116;
	});
	return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Like the library Twitch uses, it skips the linear part of the formula for `x` and `z` */
function toRgb([lightness, a, b]: number[]): number[] {
	const dark = lightness <= 8;
	const middle = dark ? (lightness / 903.3) * 7.787 + 16 / 116 : (lightness + 16) / 116;
	const x = (WHITE[0] / 100) * (middle + a / 500) ** 3;
	const y = dark ? lightness / 903.3 : middle ** 3;
	const z = (WHITE[2] / 100) * (middle - b / 200) ** 3;

	return [
		3.2406 * x - 1.5372 * y - 0.4986 * z,
		-0.9689 * x + 1.8758 * y + 0.0415 * z,
		0.0557 * x - 0.204 * y + 1.057 * z
	].map((value) => {
		const ratio = value > 0.0031308 ? 1.055 * value ** (1 / 2.4) - 0.055 : value * 12.92;
		return 255 * Math.min(Math.max(ratio, 0), 1);
	});
}

/** The color Twitch's "Readable Colors" shows: its lightness changes by 10% until it can be read */
export function readableColor(color: string, theme: 'dark' | 'light'): string {
	let rgb = rgbChannels(color);
	if (theme === 'dark' && rgb.every((value) => value < NEARLY_BLACK)) return BLACK_REPLACEMENT;

	const background = backgrounds[theme];
	for (let step = 0; step < MAX_STEPS && contrast(rgb, background) < MIN_CONTRAST; step++) {
		const [lightness, a, b] = toLab(rgb);
		rgb = toRgb([lightness * (theme === 'dark' ? 1.1 : 0.9), a, b]);
	}

	const hex = rgb.map((value) => Math.round(value).toString(16).padStart(2, '0')).join('');
	return `#${hex.toUpperCase()}`;
}
