import type { Badge } from '#lib/types/cosmetics.ts';

import { CUSTOM_PROVIDER } from '#lib/custom.ts';
import { byOrder } from '#lib/utils/order.ts';
import { slotKey } from '#lib/cosmetics.ts';

interface PresetColors {
	background: string;
	text: string;
}

/** Add a JSON file in this folder to register a chat preset */
export interface Preset {
	id: string;
	name: string;
	order?: number;
	allProviders?: boolean;
	/** Path inside `static` */
	logo?: string;
	/** List visible slots left to right. `bttv/pro` selects one slot, `bttv` the rest */
	badgeOrder: string[];
	/** IDs of the providers that show only their first badge in `badgeOrder` */
	singleBadge?: string[];
	/** IDs of the providers whose paints are shown */
	paints: string[];
	/** Use the channel's FrankerFaceZ badge images */
	channelBadges: boolean;
	font: string;
	fontSize: number | string;
	lineHeight: number | string;
	badgeSize: number;
	dark: PresetColors;
	light: PresetColors;
}

const files = import.meta.glob<Omit<Preset, 'id'>>('./*.json', { import: 'default', eager: true });

const defaultPreset: Preset = { ...files['./default.json'], id: 'default' };
const all: Preset = {
	...defaultPreset,
	id: 'all',
	name: 'All',
	allProviders: true,
	badgeOrder: [],
	paints: []
};
const clients = Object.entries(files)
	.filter(([path]) => path !== './default.json')
	.map(([path, preset]) => ({ id: path.slice(2, -5), ...preset }))
	.sort(byOrder);

export const presets: Preset[] = [all, defaultPreset, ...clients];

export const getPreset = (id: string | null | undefined): Preset =>
	presets.find((preset) => preset.id === id) ?? defaultPreset;

/** Custom badges appear first in every preset */
export function arrangeBadges(preset: Preset, badges: Badge[]): Badge[] {
	const { badgeOrder, singleBadge = [], allProviders } = preset;

	const rank = (badge: Badge): number => {
		if (badge.provider === CUSTOM_PROVIDER) return -1;
		if (allProviders) return 0;
		const slot = badgeOrder.indexOf(slotKey(badge));
		return slot !== -1 ? slot : badgeOrder.indexOf(badge.provider);
	};
	const shown = (badge: Badge) => badge.provider === CUSTOM_PROVIDER || rank(badge) !== -1;

	return badges
		.filter(shown)
		.sort((a, b) => rank(a) - rank(b))
		.filter(
			({ provider }, index, sorted) =>
				!singleBadge.includes(provider) ||
				sorted.findIndex((badge) => badge.provider === provider) === index
		);
}

export const showsPaint = ({ paints, allProviders }: Preset, provider: string): boolean =>
	allProviders || provider === CUSTOM_PROVIDER || paints.includes(provider);
