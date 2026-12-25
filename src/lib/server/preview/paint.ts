import type { PaintMotion, PaintStyle } from '#lib/types/cosmetics.ts';

const BASE_FONT_SIZE = 50;
const MAX_STOPS = 600;

export type Style = Record<string, string | number>;

interface Stop {
	color: string;
	at: number;
}

const toHex = (value: number): string => Math.round(value).toString(16).padStart(2, '0');

const channels = (color: string): number[] =>
	[1, 3, 5, 7].map((start) => parseInt(color.slice(start, start + 2) || 'ff', 16));

function mix(from: string, to: string, ratio: number): string {
	const target = channels(to);
	return `#${channels(from)
		.map((value, i) => toHex(value + (target[i] - value) * ratio))
		.join('')}`;
}

const resolveUserColor = (css: string, color: string): string =>
	css
		.replace(
			/color-mix\(in srgb, var\(--user-color\) (\d+)%, (transparent|white)\)/g,
			(_, percentage, other) =>
				mix(color, other === 'white' ? '#FFFFFF' : `${color}00`, 1 - percentage / 100)
		)
		.replaceAll('var(--user-color)', color);

export function expandGradients(css: string): string {
	return css.replace(
		/repeating-((?:linear|radial)-gradient)\(([^,()]+), ([^()]+)\)/g,
		(_, type: string, shape: string, list: string) => {
			const stops = list.split(', ').map((stop): Stop => {
				const [color, at] = stop.split(' ');
				return { color, at: parseFloat(at) };
			});

			const first = stops[0].at;
			const length = stops.at(-1)!.at - first;
			if (length <= 0) return `${type}(${shape}, ${list}, ${list})`;

			const period = Math.max(length, (100 * stops.length) / MAX_STOPS);
			const repeated: Stop[] = [];

			for (let start = (first % period) - period; start < 100; start += period) {
				for (const { color, at } of stops) {
					repeated.push({ color, at: start + ((at - first) * period) / length });
				}
			}

			return `${type}(${shape}, ${cut(repeated)
				.map(({ color, at }) => `${color} ${at}%`)
				.join(', ')})`;
		}
	);
}

function cut(stops: Stop[]): Stop[] {
	return stops.flatMap((stop, i) => {
		const edge = stop.at < 0 ? 0 : 100;
		if (stop.at >= 0 && stop.at <= 100) return stop;

		const inside = stops[edge === 0 ? i + 1 : i - 1];
		if (!inside || inside.at < 0 || inside.at > 100) return [];

		const ratio = (edge - inside.at) / (stop.at - inside.at);
		return { color: mix(inside.color, stop.color, ratio), at: edge };
	});
}

const drawOutline = (color: string): string =>
	['1px 0', '-1px 0', '0 -1px', '0 1px', '0 2px']
		.map((offset) => `drop-shadow(${color} ${offset} 0)`)
		.join(' ');

const scaleLengths = (css: string, scale: number): string =>
	css.replace(/(-?[\d.]+)px/g, (_, length) => `${Number((length * scale).toFixed(2))}px`);

const LENGTH = /(-?\d*\.?\d+)(px|%)/;

/** Moves each length of `from` towards `to`. Lists that don't line up jump halfway */
function between(from: string, to: string, ratio: number): string {
	const start = from.split(LENGTH);
	const end = to.split(LENGTH);
	const aligned =
		start.length === end.length && start.every((part, i) => i % 3 === 1 || part === end[i]);
	if (!aligned) return ratio < 0.5 ? from : to;

	return start
		.map((part, i) => {
			if (i % 3 !== 1) return part;
			const value = Number(part) + (Number(end[i]) - Number(part)) * ratio;
			return String(Number(value.toFixed(2)));
		})
		.join('');
}

function motionPosition({ frames }: PaintMotion, progress: number): string {
	const next = frames.findIndex(({ offset }) => offset >= progress);
	if (next === -1) return frames.at(-1)!.position;
	if (next === 0) return frames[0].position;

	const from = frames[next - 1];
	const to = frames[next];
	const span = to.offset - from.offset;
	return between(from.position, to.position, span > 0 ? (progress - from.offset) / span : 1);
}

/** Halfway through the first change, where a sweep shows best on a still image */
export function stillProgress({ frames }: PaintMotion): number {
	const change = frames.findIndex(
		(frame, i) => i > 0 && frame.position !== frames[i - 1].position
	);
	return change > 0 ? (frames[change - 1].offset + frames[change].offset) / 2 : 0.5;
}

function position({ repeat, motion, layout }: PaintStyle, scale: number, progress: number): Style {
	const moved = motion && scaleLengths(motionPosition(motion, progress), scale);

	if (layout) {
		return {
			backgroundPosition: moved || layout.position,
			backgroundSize: scaleLengths(layout.size, scale),
			backgroundRepeat: layout.repeat
		};
	}

	if (repeat === 'x') return { backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' };
	return {
		backgroundSize: '100% 100%',
		backgroundRepeat: 'no-repeat',
		...(moved && { backgroundPosition: moved })
	};
}

export function paintStyle(
	paint: PaintStyle,
	color: string,
	fontSize: number,
	progress: number
): Style {
	const { image, filter, opacity, outline } = paint;
	const scale = fontSize / BASE_FONT_SIZE;
	const filters = [outline && drawOutline(outline), filter].filter(Boolean).join(' ');

	return {
		color: 'transparent',
		backgroundColor: color,
		backgroundClip: 'text',
		...position(paint, scale, progress),
		...(image && { backgroundImage: expandGradients(resolveUserColor(image, color)) }),
		...(filters && { filter: scaleLengths(resolveUserColor(filters, color), scale) }),
		...(opacity !== null && { opacity })
	};
}
