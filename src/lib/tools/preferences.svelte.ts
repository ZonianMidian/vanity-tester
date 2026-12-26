import type { Tester } from '#lib/tester/state.svelte.ts';

import { parseRelease, type Release } from '#lib/utils/releases.ts';
import { parseSortMode, type SortMode } from '#lib/utils/sort.ts';
import { parseFormat, type Format } from '#lib/utils/formats.ts';
import { parseUsage, type Usage } from '#lib/utils/usages.ts';
import { deleteCookie, writeCookie } from './cookies';
import { getContext, setContext } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import { setMotion } from './motion';
import { track } from './analytics';

interface SavedPreferences {
	preset: string | null;
	counts: boolean;
	paintNames: boolean;
	motion: boolean | null;
	sort: SortMode;
	format: Format;
	release: Release;
	usage: Usage;
	hidden: string[];
	order: string[];
}

const SEPARATOR = '.';
const KEY = Symbol('preferences');

export const readPreferences = (read: (name: string) => string | undefined): SavedPreferences => ({
	preset: read('preset') ?? null,
	counts: read('counts') === '1',
	paintNames: read('paint-names') !== '0',
	motion: read('motion') ? read('motion') === '1' : null,
	sort: parseSortMode(read('sort')),
	format: parseFormat(read('format')),
	release: parseRelease(read('release')),
	usage: parseUsage(read('usage')),
	hidden: read('hidden')?.split(SEPARATOR).filter(Boolean) ?? [],
	order: read('order')?.split(SEPARATOR).filter(Boolean) ?? []
});

function save(name: string, value: string): void {
	if (value) writeCookie(name, value);
	else deleteCookie(name);
}

class Preferences {
	preset = $state<string | null>(null);
	counts = $state(false);
	paintNames = $state(true);
	motion = $state<boolean | null>(null);
	sort = $state<SortMode>('default');
	format = $state<Format>('all');
	release = $state<Release>('all');
	usage = $state<Usage>('owned');
	order = $state.raw<readonly string[]>([]);
	readonly hidden: SvelteSet<string>;

	constructor({
		preset,
		counts,
		paintNames,
		motion,
		sort,
		format,
		release,
		usage,
		hidden,
		order
	}: SavedPreferences) {
		this.preset = preset;
		this.counts = counts;
		this.paintNames = paintNames;
		this.motion = motion;
		this.sort = sort;
		this.format = format;
		this.release = release;
		this.usage = usage;
		this.hidden = new SvelteSet(hidden);
		this.order = order;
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

	#saveOrder(order: readonly string[]): void {
		if (order.join() === this.order.join()) return;
		this.order = order;
		save('order', order.join(SEPARATOR));
	}
}

export const createPreferences = (saved: SavedPreferences): Preferences =>
	setContext(KEY, new Preferences(saved));

export const getPreferences = (): Preferences => getContext(KEY);
