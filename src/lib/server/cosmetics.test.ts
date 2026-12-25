import type { ProviderDefinition, ChannelUserSource } from './providers/types';

import { beforeEach, expect, it, vi } from 'vitest';
import { getUserCosmetics } from './cosmetics';

const { providers } = vi.hoisted(() => ({ providers: [] as ProviderDefinition[] }));

vi.mock('./redis', () => ({ getRedis: () => null }));
vi.mock('./providers', () => ({ providers }));

const identity = (id: string, login: string) => ({
	id,
	login,
	name: login,
	color: null,
	avatar: null
});
const badge = (id: string, slot = 'base') => ({ id, title: id, image: '', slot });
const ada = identity('1', 'ada');
const channel = identity('2', 'grace');

/** Each test needs its own provider, because the answers are cached by its ID */
function setup(id: string, local: ChannelUserSource) {
	providers.push({
		id,
		name: id,
		website: '',
		order: 1,
		slots: ['role', 'base'],
		catalog: async () => ({ badges: [badge('global'), badge('other')] }),
		user: async () => ({ badges: ['global', 'other'], activeBadges: ['global'] }),
		channelUser: async () => local
	});
}

beforeEach(() => {
	providers.length = 0;
});

it('wears the global badge that was chosen for the channel', async () => {
	setup('a', { badges: [badge('mod', 'role')], active: ['mod', 'other'], complete: true });
	expect((await getUserCosmetics(ada)).active).toEqual(['a:global']);
	expect((await getUserCosmetics(ada, channel)).active).toEqual(['a:other', 'a:mod@2']);
});

it('replaces the global badge with the one of the channel in the same slot', async () => {
	setup('c', { badges: [badge('artist')], active: ['artist'], complete: true });
	expect((await getUserCosmetics(ada, channel)).active).toEqual(['c:artist@2']);
});

it('adds the channel badges to the global ones when the provider only knows those', async () => {
	setup('d', { badges: [badge('bot', 'role')], active: ['bot'] });
	expect((await getUserCosmetics(ada, channel)).active).toEqual(['d:global', 'd:bot@2']);
});
