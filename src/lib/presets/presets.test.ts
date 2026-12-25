import type { Badge } from '#lib/types/cosmetics.ts';

import { arrangeBadges, getPreset, presets } from './index';
import { providers } from '#lib/server/providers/index.ts';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';

const badge = (provider: string, slot = 'base'): Badge => ({
	ref: `${provider}:${slot}`,
	provider,
	id: slot,
	title: slot,
	image: '',
	slot
});

const refs = (badges: Badge[]) => badges.map(({ ref }) => ref);

describe('presets', () => {
	it.each(presets)('$name only names things that exist', (preset) => {
		const known = new Set(
			providers.flatMap(({ id, slots = ['base'] }) => [
				id,
				...slots.map((slot) => `${id}/${slot}`)
			])
		);
		const used = [...preset.paints, ...preset.badgeOrder, ...(preset.singleBadge ?? [])];

		expect(used.filter((name) => !known.has(name))).toEqual([]);
		if (preset.logo) expect(existsSync(`static${preset.logo}`)).toBe(true);
	});

	it('can place the slots of a provider apart from each other', () => {
		const badges = [
			badge('twitch', 'role'),
			badge('twitch', 'subscriber'),
			badge('twitch'),
			badge('ffz'),
			badge('ffz', 'bot')
		];

		expect(refs(arrangeBadges(getPreset('ffz'), badges))).toEqual([
			'twitch:role',
			'ffz:bot',
			'ffz:base',
			'twitch:subscriber',
			'twitch:base'
		]);
	});

	it('can show only the first badge of a provider', () => {
		const badges = [
			badge('chatsen', 'patreon'),
			badge('chatsen', 'early'),
			badge('chatsen'),
			badge('twir', 'team'),
			badge('twir', 'supporter')
		];

		expect(refs(arrangeBadges(getPreset('twirchat'), badges))).toEqual([
			'chatsen:base',
			'twir:team',
			'twir:supporter'
		]);
	});
});
