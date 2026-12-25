export const sortModes = ['default', 'name-asc', 'name-desc', 'users-desc', 'users-asc'] as const;
export type SortMode = (typeof sortModes)[number];

interface Sortable {
	title: string;
	count?: number;
}

const withoutSeparators = (title: string): string =>
	title.replace(/(?<=\d)[.,\s](?=\d{3}(?!\d))/g, '');

export const parseSortMode = (value: string | undefined): SortMode =>
	sortModes.find((mode) => mode === value) ?? 'default';

/** Unknown counts sort last in both directions. They and the ties keep the order of the provider */
export function sortItems<Item extends Sortable>(
	items: Item[],
	mode: SortMode,
	locale?: string | null
): Item[] {
	if (mode === 'default') return items;

	if (mode === 'users-asc' || mode === 'users-desc') {
		const direction = mode === 'users-asc' ? 1 : -1;
		return items.toSorted((a, b) => {
			if (a.count === undefined || b.count === undefined) {
				return Number(a.count === undefined) - Number(b.count === undefined);
			}
			return direction * (a.count - b.count);
		});
	}

	const { compare } = new Intl.Collator(locale ?? undefined, { numeric: true });
	const names = new Map(items.map((item) => [item, withoutSeparators(item.title)]));
	const byName = (a: Item, b: Item) => compare(names.get(a)!, names.get(b)!);

	return items.toSorted((a, b) => (mode === 'name-asc' ? byName(a, b) : byName(b, a)));
}
