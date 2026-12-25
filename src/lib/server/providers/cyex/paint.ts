import type { PaintStyle } from '#lib/types/cosmetics.ts';

export interface CyexImage {
	animated: boolean;
	files: { url: string }[];
}

export interface CyexPaint {
	id: string;
	name: string;
	kind: 'LINEAR_GRADIENT' | 'RADIAL_GRADIENT' | 'IMAGE';
	angle: number;
	repeat: boolean;
	shape: 'CIRCLE' | 'ELLIPSE';
	color: string | null;
	stops: { at: number; color: string }[];
	shadows: { x: number; y: number; radius: number; color: string }[];
	image: CyexImage | null;
}

const isColor = (value: string | null): value is string =>
	!!value && /^#[\da-f]{6}([\da-f]{2})?$/i.test(value);

export const imageUrl = (image: CyexImage | null): string | undefined =>
	image?.files.find(({ url }) => /^https:\/\/cdn\.cyex\.tv\/[\w./-]+\/4x\.webp$/.test(url))?.url;

function gradient({ kind, angle, repeat, shape, stops }: CyexPaint): string {
	const colors = stops
		.filter(({ at, color }) => isColor(color) && Number.isFinite(at))
		.map(({ at, color }) => `${color} ${+(at * 100).toFixed(2)}%`);
	if (colors.length < 2 || !Number.isFinite(angle)) return '';

	const type = kind === 'LINEAR_GRADIENT' ? 'linear' : 'radial';
	const from = kind === 'LINEAR_GRADIENT' ? `${angle}deg` : shape.toLowerCase();
	return `${repeat ? 'repeating-' : ''}${type}-gradient(${from}, ${colors.join(', ')})`;
}

/** The paint's color shows through the transparent parts of its texture */
function texture({ image, color, repeat }: CyexPaint): Pick<PaintStyle, 'image' | 'layout'> {
	const url = imageUrl(image);
	const fill = isColor(color) ? `linear-gradient(${color}, ${color})` : null;
	if (!url) return { image: fill ?? '' };

	return {
		image: [`url("${url}")`, fill].filter(Boolean).join(', '),
		layout: {
			position: 'center',
			size: `${repeat ? 'auto 100%' : 'cover'}${fill ? ', 100% 100%' : ''}`,
			repeat: `${repeat ? 'repeat' : 'no-repeat'}${fill ? ', no-repeat' : ''}`
		}
	};
}

export function computePaintStyle(paint: CyexPaint): PaintStyle {
	const shadows = paint.shadows
		.filter(
			({ x, y, radius, color }) =>
				isColor(color) && [x, y, radius].every(Number.isFinite) && radius >= 0
		)
		.map(({ x, y, radius, color }) => `drop-shadow(${color} ${x}px ${y}px ${radius}px)`);

	return {
		...(paint.kind === 'IMAGE' ? texture(paint) : { image: gradient(paint) }),
		filter: shadows.join(' ') || null,
		opacity: null
	};
}
