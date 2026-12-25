import type { PaintStyle } from '#lib/types/cosmetics.ts';

interface Color {
	hex: string;
}

interface Gradient {
	repeating: boolean;
	stops: { at: number; color: Color }[];
}

type Layer =
	| (Gradient & { __typename: 'PaintLayerTypeLinearGradient'; angle: number })
	| (Gradient & { __typename: 'PaintLayerTypeRadialGradient'; shape: string })
	| { __typename: 'PaintLayerTypeSingleColor'; color: Color }
	| {
			__typename: 'PaintLayerTypeImage';
			images: { url: string; scale: number; frameCount: number }[];
	  };

export interface PaintData {
	layers: { ty: Layer; opacity: number }[];
	shadows: { color: Color; offsetX: number; offsetY: number; blur: number }[];
}

export const isCdnImage = (url: string) => /^https:\/\/cdn\.7tv\.app\/[\w./-]+$/.test(url);

export const isAnimated = ({ layers }: PaintData): boolean =>
	layers.some(
		({ ty }) =>
			ty.__typename === 'PaintLayerTypeImage' &&
			Array.isArray(ty.images) &&
			ty.images.some(({ frameCount }) => frameCount > 1)
	);

const PROXY_MAX_FRAMES = 400;

/** The 7TV CDN is slow, so its images go through wsrv.nl, which refuses more than 400 frames */
export const proxied = (url: string, frames: number) =>
	frames > PROXY_MAX_FRAMES ? url : `https://wsrv.nl/?n=-1&url=${url}`;

function color({ hex }: Color, opacity = 1) {
	if (!/^#[\da-f]{6}([\da-f]{2})?$/i.test(hex)) return null;
	if (opacity >= 1) return hex;
	const alpha = hex.length === 9 ? parseInt(hex.slice(7), 16) : 255;
	return (
		hex.slice(0, 7) +
		Math.round(alpha * opacity)
			.toString(16)
			.padStart(2, '0')
	);
}

function background({ ty, opacity }: PaintData['layers'][number]) {
	if (!Number.isFinite(opacity) || opacity <= 0) return null;
	switch (ty.__typename) {
		case 'PaintLayerTypeImage': {
			if (!Array.isArray(ty.images)) return null;
			const images = ty.images.filter(({ url, scale }) => scale === 1 && isCdnImage(url));
			const image = images.find(({ frameCount }) => frameCount > 1) ?? images[0];
			return image ? `url("${proxied(image.url, image.frameCount)}")` : null;
		}
		case 'PaintLayerTypeSingleColor': {
			const value = color(ty.color, opacity);
			return value && `linear-gradient(${value}, ${value})`;
		}
		case 'PaintLayerTypeLinearGradient':
		case 'PaintLayerTypeRadialGradient': {
			if (!Array.isArray(ty.stops)) return null;
			const stops = [];
			for (const stop of ty.stops) {
				const value = color(stop.color, opacity);
				const percent = stop.at * 100;
				if (value && Number.isFinite(percent)) stops.push(`${value} ${percent}%`);
			}
			if (stops.length === 0) return null;
			if (stops.length === 1) stops.push(stops[0]);
			const prefix = ty.repeating ? 'repeating-' : '';
			if (ty.__typename === 'PaintLayerTypeLinearGradient') {
				if (!Number.isFinite(ty.angle)) return null;
				return `${prefix}linear-gradient(${ty.angle}deg, ${stops.join(', ')})`;
			}
			const shape = ty.shape === 'CIRCLE' ? 'circle' : 'ellipse';
			return `${prefix}radial-gradient(${shape}, ${stops.join(', ')})`;
		}
	}
}

export function computePaintStyle({ layers, shadows }: PaintData): PaintStyle {
	const image = layers.map(background).filter(Boolean).reverse().join(', ');
	const filter = shadows
		.map(({ color: shade, offsetX, offsetY, blur }) => {
			const value = color(shade);
			if (!value || ![offsetX, offsetY, blur].every(Number.isFinite) || blur < 0) return null;
			return `drop-shadow(${value} ${offsetX}px ${offsetY}px ${blur}px)`;
		})
		.filter(Boolean)
		.join(' ');
	const single = layers.length === 1 ? layers[0] : null;
	const opacity =
		image && single?.ty.__typename === 'PaintLayerTypeImage' && single.opacity < 1
			? single.opacity
			: null;
	return { image, filter: filter || null, opacity };
}
