import type { CustomCosmetics, CustomBadge, CustomPaint } from '#lib/types/cosmetics.ts';

import { restoreCustom, emptyCustom, MAX_CUSTOM } from '#lib/custom.ts';

const STORAGE_KEY = 'custom';

function replace<T extends { id: string }>(items: T[], item: T): T[] {
	const index = items.findIndex(({ id }) => id === item.id);
	if (index !== -1) return items.with(index, item);
	return items.length < MAX_CUSTOM ? [...items, item] : items;
}

export class CustomCollection {
	badges = $state.raw<CustomBadge[]>([]);
	paints = $state.raw<CustomPaint[]>([]);

	readonly #stored: boolean;

	constructor({ badges, paints }: CustomCosmetics = emptyCustom(), stored = false) {
		this.badges = badges;
		this.paints = paints;
		this.#stored = stored;
	}

	get size(): number {
		return this.badges.length + this.paints.length;
	}

	isFull(kind: 'badges' | 'paints'): boolean {
		return this[kind].length >= MAX_CUSTOM;
	}

	/** Reads what this browser saved, which only exists after the page loads */
	restore(): void {
		if (!this.#stored) return;

		try {
			const saved = localStorage.getItem(STORAGE_KEY);
			const { badges, paints } = restoreCustom(saved ? JSON.parse(saved) : null);
			this.badges = badges;
			this.paints = paints;
		} catch {
			// Blocked storage
		}
	}

	saveBadge(badge: CustomBadge): void {
		this.badges = replace(this.badges, badge);
		this.#persist();
	}

	savePaint(paint: CustomPaint): void {
		this.paints = replace(this.paints, paint);
		this.#persist();
	}

	remove(kind: 'badges' | 'paints', id: string): void {
		if (kind === 'badges') this.badges = this.badges.filter((badge) => badge.id !== id);
		else this.paints = this.paints.filter((paint) => paint.id !== id);
		this.#persist();
	}

	toJSON(): CustomCosmetics {
		return { badges: this.badges, paints: this.paints };
	}

	#persist(): void {
		if (!this.#stored) return;

		try {
			if (this.size) localStorage.setItem(STORAGE_KEY, JSON.stringify(this));
			else localStorage.removeItem(STORAGE_KEY);
		} catch {
			// Blocked storage
		}
	}
}

/** What the visitor created. A shared link brings its own collection instead */
export const library = new CustomCollection(emptyCustom(), true);

/** Shared links whose custom content the visitor already agreed to see */
// eslint-disable-next-line svelte/prefer-svelte-reactivity
export const acknowledged = new Set<string>();
