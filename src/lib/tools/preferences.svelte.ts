import type { Tester } from '#lib/tester/state.svelte.ts';

import { parseRelease, type Release } from '#lib/utils/releases.ts';
import { parseSortMode, type SortMode } from '#lib/utils/sort.ts';
import { parseFormat, type Format } from '#lib/utils/formats.ts';
import { parseUsage, type Usage } from '#lib/utils/usages.ts';
import { readableColor } from '#lib/utils/readable.ts';
import { deleteCookie, writeCookie } from './cookies';
import { getContext, setContext } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { setMotion } from './motion';
import { track } from './analytics';

interface SavedPreferences {
	preset: string | null;
	counts: boolean;
	paintNames: boolean;
	readableColors: boolean;
	motion: boolean | null;
	sort: SortMode;
	format: Format;
	release: Release;
	usage: Usage;
	hidden: string[];
	order: string[];
	collapsed: Record<string, boolean>;
}

const SEPARATOR = '.';
/** Marks the sections that were opened */
const OPEN = '-';
/** Stands for every section without its own choice */
const EVERY_SECTION = '*';
const KEY = Symbol('preferences');

export const readPreferences = (read: (name: string) => string | undefined): SavedPreferences => ({
	preset: read('preset') ?? null,
	counts: read('counts') === '1',
	paintNames: read('paint-names') !== '0',
	readableColors: read('readable-colors') !== '0',
	motion: read('motion') ? read('motion') === '1' : null,
	sort: parseSortMode(read('sort')),
	format: parseFormat(read('format')),
	release: parseRelease(read('release')),
	usage: parseUsage(read('usage')),
	hidden: read('hidden')?.split(SEPARATOR).filter(Boolean) ?? [],
	order: read('order')?.split(SEPARATOR).filter(Boolean) ?? [],
	collapsed: Object.fromEntries(
		(read('collapsed')?.split(SEPARATOR).filter(Boolean) ?? []).map((entry) =>
			entry.startsWith(OPEN) ? [entry.slice(OPEN.length), false] : [entry, true]
		)
	)
});

function save(name: string, value: string): void {
	if (value) writeCookie(name, value);
	else deleteCookie(name);
}

class Preferences {
	preset = $state<string | null>(null);
	counts = $state(false);
	paintNames = $state(true);
	readableColors = $state(true);
	motion = $state<boolean | null>(null);
	sort = $state<SortMode>('default');
	format = $state<Format>('all');
	release = $state<Release>('all');
	usage = $state<Usage>('owned');
	order = $state.raw<readonly string[]>([]);
	#collapsed = $state.raw<Readonly<Record<string, boolean>>>({});
	readonly hidden: SvelteSet<string>;

	constructor({
		preset,
		counts,
		paintNames,
		readableColors,
		motion,
		sort,
		format,
		release,
		usage,
		hidden,
		order,
		collapsed
	}: SavedPreferences) {
		this.preset = preset;
		this.counts = counts;
		this.paintNames = paintNames;
		this.readableColors = readableColors;
		this.motion = motion;
		this.sort = sort;
		this.format = format;
		this.release = release;
		this.usage = usage;
		this.hidden = new SvelteSet(hidden);
		this.order = order;
		this.#collapsed = collapsed;
	}

	choosePreset(id: string): void {
		this.preset = id;
		save('preset', id);
	}

	toggleCounts(): void {
		this.counts = !this.counts;
		save('counts', this.counts ? '1' : '');
		track('toggle-user-count', { value: this.counts });
	}

	togglePaintNames(): void {
		this.paintNames = !this.paintNames;
		save('paint-names', this.paintNames ? '' : '0');
		track('toggle-paint-names', { value: this.paintNames });
	}

	toggleReadableColors(): void {
		this.readableColors = !this.readableColors;
		save('readable-colors', this.readableColors ? '' : '0');
		track('toggle-readable-colors', { value: this.readableColors });
	}

	/** Without a `theme` it follows the `color-scheme` of the page */
	nameColor(color: string, theme?: 'dark' | 'light'): string {
		if (!this.readableColors) return color;
		return theme
			? readableColor(color, theme)
			: `light-dark(${readableColor(color, 'light')}, ${readableColor(color, 'dark')})`;
	}

	chooseMotion(motion: boolean | null): void {
		if (this.motion === motion) return;
		this.motion = motion;
		save('motion', motion === null ? '' : motion ? '1' : '0');
		setMotion(motion);
		track('animations', { value: motion === null ? 'system' : motion ? 'on' : 'off' });
	}

	chooseSort(mode: SortMode): void {
		if (this.sort === mode) return;
		this.sort = mode;
		save('sort', mode === 'default' ? '' : mode);
		track('sort', { value: mode });
	}

	chooseFormat(tester: Tester, format: Format): void {
		tester.format = format;
		if (this.format === format) return;
		this.format = format;
		save('format', format === 'all' ? '' : format);
		track('format', { value: format });
	}

	chooseRelease(tester: Tester, release: Release): void {
		tester.release = release;
		if (this.release === release) return;
		this.release = release;
		save('release', release === 'all' ? '' : release);
		track('release', { value: release });
	}

	chooseUsage(tester: Tester, usage: Usage): void {
		tester.usage = usage;
		if (this.usage === usage) return;
		this.usage = usage;
		save('usage', usage === 'owned' ? '' : usage);
		track('usage', { value: usage });
	}

	showProviders(
		tester: Tester,
		visible: boolean,
		ids = tester.providers.map(({ id }) => id)
	): void {
		for (const id of ids) {
			if (visible) this.hidden.delete(id);
			else this.hidden.add(id);

			if (tester.hidden.has(id) === visible) {
				tester.toggleProvider(id);
				track(`provider-${id}`, { value: visible });
			}
		}

		save('hidden', [...this.hidden].join(SEPARATOR));
	}

	moveProvider(tester: Tester, from: number, to: number): void {
		this.#saveOrder(tester.moveProvider(from, to));
	}

	resetOrder(tester: Tester): void {
		tester.order = [];
		this.#saveOrder([]);
		track('reset-provider-order');
	}

	isCollapsed(section: string, fallback = false): boolean {
		return this.#collapsed[section] ?? this.#collapsed[EVERY_SECTION] ?? fallback;
	}

	collapse(section: string, collapsed: boolean): void {
		this.#saveCollapsed({ ...this.#collapsed, [section]: collapsed });
	}

	collapseAll(): void {
		this.#saveCollapsed({ [EVERY_SECTION]: true });
		track('collapse-all');
	}

	#saveCollapsed(collapsed: Record<string, boolean>): void {
		this.#collapsed = collapsed;
		save(
			'collapsed',
			Object.entries(collapsed)
				.map(([section, closed]) => (closed ? section : OPEN + section))
				.join(SEPARATOR)
		);
	}

	#saveOrder(order: readonly string[]): void {
		if (order.join() === this.order.join()) return;
		this.order = order;
		save('order', order.join(SEPARATOR));
	}
}

export const createPreferences = (saved: SavedPreferences): Preferences =>
	setContext(KEY, new Preferences(saved));

export const getPreferences = (): Preferences => getContext(KEY);
