import type { PaintStyle, Badge } from '#lib/types/cosmetics.ts';

import font from '@fontsource/inter/files/inter-latin-700-normal.woff?inline';
import logo from '../../../../static/favicon-96x96.png?inline';
import { paintStyle, type Style } from './paint';
import { jsx } from 'satori/jsx/jsx-runtime';
import satori, { type Font } from 'satori';

export const WIDTH = 1200;
export const HEIGHT = 630;
const CONTENT_WIDTH = 1080;

const BADGE_GAP = 16;
const MAX_BADGE_SIZE = 112;
const MIN_BADGE_SIZE = 56;
const MAX_FONT_SIZE = 150;

const colors = { background: '#211b30', text: '#e3deee' };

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

const box = (style: Style, children?: unknown) =>
	jsx('div', { style: { display: 'flex', ...style }, children });

const picture = (src: string, size: number) =>
	jsx('img', { src, width: size, height: size, style: { objectFit: 'contain' } });

export async function fitName(text: string): Promise<number> {
	const svg = await satori(box({ fontSize: 100, whiteSpace: 'nowrap' }, text), {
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

function drawPage(children: unknown): Promise<string> {
	const page = box(
		{
			width: WIDTH,
			height: HEIGHT,
			flexDirection: 'column',
			alignItems: 'center',
			justifyContent: 'center',
			backgroundColor: colors.background,
			fontFamily: 'Inter'
		},
		children
	);

	return satori(page, { width: WIDTH, height: HEIGHT, fonts });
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
			[picture(logo, 48), 'Vanity Tester']
		)
	]);
}

export const drawSiteCard = (): Promise<string> =>
	drawPage(
		box({ alignItems: 'center', gap: 48, fontSize: 110, color: colors.text }, [
			picture(logo, 256),
			'Vanity Tester'
		])
	);
