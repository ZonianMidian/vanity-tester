import { readableColor } from './readable';
import { expect, it } from 'vitest';

it('shows the same colors as the "Readable Colors" of Twitch', () => {
	const shown = (color: string) => [readableColor(color, 'dark'), readableColor(color, 'light')];

	expect(shown('#0000FF')).toEqual(['#8B58FF', '#0000FF']);
	expect(shown('#FFD400')).toEqual(['#FFD400', '#866A00']);
	expect(shown('#8A2BE2')).toEqual(['#B454FF', '#8A2BE2']);
	expect(shown('#000000')).toEqual(['#7A7A7A', '#000000']);
});
