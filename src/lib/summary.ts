const MAX_NAMES = 8;
const MAX_NAME = 60;

export function clip(text: string, limit: number): string {
	const characters = Array.from(text);
	return characters.length > limit ? `${characters.slice(0, limit - 1).join('')}…` : text;
}

/**
 * What a look wears, one line per kind. Link previews are read in any language, so an emoji says
 * what each line is about
 */
export function wornLines(
	badges: string[],
	paint: string | null | undefined,
	write: (name: string) => string = (name) => name
): string[] {
	const names = [...new Set(badges)];
	const shown = names.slice(0, MAX_NAMES).map((name) => write(clip(name, MAX_NAME)));
	const rest = names.length - shown.length;

	return [
		...(paint ? [`🎨 ${write(clip(paint, MAX_NAME))}`] : []),
		...(shown.length ? [`🏅 ${[...shown, ...(rest ? [`+${rest}`] : [])].join(' · ')}`] : [])
	];
}
