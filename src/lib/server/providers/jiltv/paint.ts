import type { PaintStyle } from '#lib/types/cosmetics.ts';

export interface PaintDocument {
	shadows: { x: number; y: number; blur: number; color: string }[];
	stroke: { width: number; color: string } | null;
	fallback: string;
	still?: number | null;
}

export interface PaintTexture {
	url: string;
	still: string;
	tile?: boolean;
}

const isColor = (value: string): boolean => /^#[\da-f]{6}([\da-f]{2})?$/i.test(value);
const isTexture = (url: string): boolean => /^https:\/\/cdn\.jiltv\.app\/[\w./-]+$/.test(url);

function background({ fallback, still }: PaintDocument, texture?: PaintTexture | null): string {
	const url = texture && (still == null ? texture.url : texture.still);
	if (url && isTexture(url)) return `url("${url}")`;

	return isColor(fallback) ? `linear-gradient(${fallback}, ${fallback})` : '';
}

/** A text stroke draws seams where parts of a glyph overlap */
function outline({ width, color }: NonNullable<PaintDocument['stroke']>): string[] {
	if (!isColor(color) || !(width > 0)) return [];

	return [`${width}px 0px`, `${-width}px 0px`, `0px ${width}px`, `0px ${-width}px`].map(
		(offset) => `drop-shadow(${color} ${offset} 0px)`
	);
}

export function computePaintStyle(data: PaintDocument, texture?: PaintTexture | null): PaintStyle {
	const { shadows, stroke } = data;

	const filters = [
		...(stroke ? outline(stroke) : []),
		...(shadows ?? [])
			.filter(
				({ x, y, blur, color }) =>
					isColor(color) && [x, y, blur].every(Number.isFinite) && blur >= 0
			)
			.map(({ x, y, blur, color }) => `drop-shadow(${color} ${x}px ${y}px ${blur}px)`)
	];

	return {
		image: background(data, texture),
		filter: filters.join(' ') || null,
		opacity: null,
		...(texture?.tile && { repeat: 'x' })
	};
}
