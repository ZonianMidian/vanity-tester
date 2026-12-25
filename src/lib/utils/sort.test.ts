import { type SortMode, sortItems } from './sort';
import { expect, it } from 'vitest';

const items = [
	{ title: 'zeta' },
	{ title: 'Tier 10', count: 5 },
	{ title: 'Ñandú', count: 0 },
	{ title: 'Tier 2', count: 5 },
	{ title: 'alpha' },
	{ title: 'Beta', count: 0 },
	{ title: 'Oso', count: 30 }
];
const titles = (mode: SortMode) => sortItems(items, mode, 'es').map(({ title }) => title);

it('sorts by name in both directions, with the numbers in order', () => {
	const names = ['alpha', 'Beta', 'Ñandú', 'Oso', 'Tier 2', 'Tier 10', 'zeta'];
	expect(titles('name-asc')).toEqual(names);
	expect(titles('name-desc')).toEqual(names.toReversed());
});

it('sorts by users, with the ties in their order and the unknown ones last', () => {
	expect(titles('users-desc')).toEqual([
		'Oso',
		'Tier 10',
		'Tier 2',
		'Ñandú',
		'Beta',
		'zeta',
		'alpha'
	]);
	expect(titles('users-asc')).toEqual([
		'Ñandú',
		'Beta',
		'Tier 10',
		'Tier 2',
		'Oso',
		'zeta',
		'alpha'
	]);
});
