import type { PaintStyle, Badge } from '#lib/types/cosmetics.ts';
import type { PosedLogo } from './rotation';

import font from '@fontsource/inter/files/inter-latin-700-normal.woff?inline';
import logo from '../../../../static/favicon-96x96.png?inline';
import { paintStyle, type Style } from './paint';
import { SITE_NAME, PREVIEW } from '#lib/seo.ts';
import { jsx } from 'satori/jsx/jsx-runtime';
import satori, { type Font } from 'satori';

const { width: WIDTH, height: HEIGHT } = PREVIEW;
const CONTENT_WIDTH = 1080;

const BADGE_GAP = 16;
export const MAX_BADGE_SIZE = 112;
const MIN_BADGE_SIZE = 56;
const MAX_FONT_SIZE = 150;

export const LOGO_SIZE = 64;

export const TEXT_COLOR = '#e3deee';
const colors = { background: '#211b30', text: TEXT_COLOR };

const fonts: Font[] = [
	{ name: 'Inter', data: Buffer.from(font.slice(font.indexOf(',') + 1), 'base64'), weight: 700 }
];

export interface Card {
	name: string;
	color: string;
	badges: Pick<Badge, 'image' | 'color'>[];
	paint: PaintStyle | null;
	fontSize: number;
	progress: number;
}

/** The font would draw `4x0` as `4×0`, which changes names */
const text: Style = { fontFamily: 'Inter', fontVariantLigatures: 'none' };

const box = (style: Style, children?: unknown) =>
	jsx('div', { style: { display: 'flex', ...style }, children });

const picture = (src: string, size: number) =>
	jsx('img', { src, width: size, height: size, style: { objectFit: 'contain' } });

export async function fitName(name: string): Promise<number> {
	const svg = await satori(box({ ...text, fontSize: 100, whiteSpace: 'nowrap' }, name), {
		height: 200,
		fonts
	});
	const width = Number(svg.match(/width="([\d.]+)"/)?.[1]);

	return Math.min(MAX_FONT_SIZE, Math.floor((CONTENT_WIDTH / width) * 100));
}

function drawBadges(badges: Card['badges']) {
	const available = CONTENT_WIDTH - BADGE_GAP * (badges.length - 1);
	const size = Math.max(
		MIN_BADGE_SIZE,
		Math.min(MAX_BADGE_SIZE, Math.floor(available / badges.length))
	);

	return box(
		{ flexWrap: 'wrap', justifyContent: 'center', gap: BADGE_GAP },
		badges.map(({ image, color }) =>
			box(
				{
					borderRadius: size / 8,
					overflow: 'hidden',
					...(color && { backgroundColor: color })
				},
				picture(image, size)
			)
		)
	);
}

function drawName({ name, color, paint, fontSize, progress }: Card) {
	return box(
		{
			fontSize,
			lineHeight: 1.25,
			whiteSpace: 'nowrap',
			...(paint ? paintStyle(paint, color, fontSize, progress) : { color })
		},
		name
	);
}

/** Satori gives every box an opaque mask, and drawing each one is slower than its image */
const withoutMasks = (svg: string): string =>
	svg
		.replace(/<mask id="satori_om-[^"]*"[^>]*>.*?<\/mask>/gs, '')
		.replace(/ mask="url\(#satori_om-[^)]*\)"/g, '');

async function drawPage(children: unknown): Promise<string> {
	const page = box(
		{
			width: WIDTH,
			height: HEIGHT,
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: colors.background,
			...text
		},
		children
	);

	return withoutMasks(await satori(page, { width: WIDTH, height: HEIGHT, fonts }));
}

export function drawCard(card: Card): Promise<string> {
	return drawPage([
		box({ flexDirection: 'column', alignItems: 'center', gap: 32 }, [
			card.badges.length > 0 && drawBadges(card.badges),
			drawName(card)
		]),
		box(
			{
				position: 'absolute',
				bottom: 32,
				alignItems: 'center',
				gap: 14,
				fontSize: 28,
				color: colors.text,
				opacity: 0.8
			},
			[picture(logo, 48), SITE_NAME]
		)
	]);
}

const drawLogos = (logos: PosedLogo[]) =>
	box(
		{ position: 'absolute', width: '100%', justifyContent: 'center', gap: 34 },
		logos.map(({ image, scale, opacity }) =>
			box(
				{ width: LOGO_SIZE, height: LOGO_SIZE, transform: `scale(${scale})`, opacity },
				opacity > 0 && picture(image, LOGO_SIZE)
			)
		)
	);

/** The rows of logos are drawn on top of each other */
export const drawSiteCard = (rows: PosedLogo[][]): Promise<string> =>
	drawPage(
		box({ flexDirection: 'column', alignItems: 'center', gap: 64 }, [
			box({ alignItems: 'center', gap: 44, fontSize: 110, color: colors.text }, [
				picture(logo, 220),
				SITE_NAME
			]),
			box(
				{ position: 'relative', width: CONTENT_WIDTH, height: LOGO_SIZE },
				rows.map(drawLogos)
			)
		])
	);
