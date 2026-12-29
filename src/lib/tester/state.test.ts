import type {
	ChannelCosmetics,
	UserIdentity,
	SharedLook,
	Catalog,
	Badge,
	Paint
} from '#lib/types/cosmetics.ts';

import { DEFAULT_COLOR } from '#lib/cosmetics.ts';
import { createLayer } from '#lib/custom.ts';
import { Tester } from './state.svelte';
import { expect, it } from 'vitest';

const ada: UserIdentity = { id: '1', login: 'ada', name: 'Ada', color: null, avatar: null };

const badge = (id: string, title: string, extra: Partial<Badge> = {}): Badge => ({
	ref: `twitch:${id}`,
	provider: 'twitch',
	id,
	title,
	image: `https://example.org/${id}.png`,
	slot: 'base',
	...extra
});

const catalog = (...badges: Badge[]): Catalog => ({
	providers: [
		{
			id: 'twitch',
			name: 'Twitch',
			website: '',
			logo: null,
			order: 1,
			slots: ['role', 'base'],
			badges,
			paints: []
		}
	]
});

const channel: ChannelCosmetics = {
	channel: ada,
	badges: [badge('vip/1', 'VIP', { ref: 'twitch:vip/1@1', slot: 'role', channel: 'ada' })],
	overrides: { 'twitch:vip/1': { provider: 'ffz', image: 'https://example.org/custom.png' } }
};

const shared: SharedLook = {
	id: 'abc',
	name: 'Ada',
	user: null,
	channel: { id: '1', login: 'ada', name: 'Ada' },
	color: '#112233',
	badges: [{ ...channel.badges[0], image: 'https://example.org/custom.png' }],
	paint: null,
	overrides: true,
	custom: { badges: [], paints: [] },
	createdAt: ''
};

it('keeps what was being tried on when the language changes', () => {
	const previous = new Tester({ catalog: catalog(badge('a', 'Partner')) });
	previous.toggleBadge(previous.badgeSections[0].badges[0]);
	previous.setName('Grace');
	previous.setColor('#ABCDEF');
	previous.query = 'par';
	previous.toggleProvider('ffz');

	const next = new Tester({ catalog: catalog(badge('a', 'Socio')) }, previous);
	expect(next.badges.map(({ title }) => title)).toEqual(['Socio']);
	expect([next.name, next.color, next.query]).toEqual(['Grace', '#ABCDEF', 'par']);
	expect(next.hidden.has('ffz')).toBe(true);
});

it('shows the roles in the section of the channel instead of repeating them', () => {
	const vip = badge('vip/1', 'VIP', { slot: 'role' });
	const tester = new Tester({ catalog: catalog(vip, badge('a', 'Partner')), channel });
	expect(tester.badgeSections.map(({ badges }) => badges.map(({ ref }) => ref))).toEqual([
		['twitch:a'],
		['twitch:vip/1@1']
	]);
});

const paint = (provider: string): Paint => ({
	ref: `${provider}:a`,
	provider,
	id: 'a',
	title: provider,
	style: { image: '', filter: null, opacity: null }
});

function withPaints(...ids: string[]): Catalog {
	const [twitch] = catalog().providers;
	return { providers: ids.map((id) => ({ ...twitch, id, name: id, paints: [paint(id)] })) };
}

it('shows the paint of the first provider that is visible', () => {
	const user = { user: ada, owned: [], badges: [], paints: [], failed: [] };
	const active = ['bttv:a', '7tv:a'];
	const tester = new Tester({ catalog: withPaints('bttv', '7tv'), user: { ...user, active } });
	expect(tester.paint?.provider).toBe('bttv');

	tester.toggleProvider('bttv');
	expect(tester.paint?.provider).toBe('7tv');

	tester.togglePaint(paint('7tv'));
	expect(tester.paints).toEqual([]);
});

it('follows the order of providers that the visitor chose', () => {
	const user = {
		user: ada,
		owned: ['bttv:a', '7tv:a', 'ffz:a'],
		badges: [],
		paints: [],
		failed: []
	};
	const active = ['bttv:a', '7tv:a'];
	const data = { catalog: withPaints('bttv', '7tv', 'ffz'), user: { ...user, active } };
	const tester = new Tester(data, undefined, { order: ['7tv', 'gone'] });
	const ids = () => tester.providers.map(({ id }) => id);
	expect(ids()).toEqual(['7tv', 'bttv', 'ffz']);
	expect(tester.paint?.provider).toBe('7tv');
	expect(tester.paintSections.map(({ key }) => key)).toEqual(['7tv', 'bttv', 'ffz']);

	expect(tester.moveProvider(2, 0)).toEqual(['ffz', '7tv', 'bttv']);
	expect(tester.moveProvider(0, 2)).toEqual(['7tv', 'bttv', 'ffz']);
	expect(tester.moveProvider(0, 1)).toEqual([]);
	expect(tester.customOrder).toBe(false);
	expect(tester.paint?.provider).toBe('bttv');
});

it('leaves slots that a provider did not declare after its other ones', () => {
	const badges = [badge('new', 'New', { slot: 'unknown' }), badge('a', 'Partner')];
	const other = badge('b', 'Other', { provider: 'ffz', ref: 'ffz:b' });
	const [twitch] = catalog(...badges).providers;
	const tester = new Tester({
		catalog: { providers: [twitch, { ...twitch, id: 'ffz', badges: [other] }] }
	});

	for (const item of [other, ...badges]) tester.toggleBadge(item);
	expect(tester.badges.map(({ title }) => title)).toEqual(['Partner', 'New', 'Other']);
});

it('finds cosmetics by their title or the name of their provider', () => {
	const [twitch] = catalog(badge('a', 'Partner')).providers;
	const wydios = {
		...twitch,
		id: 'wydios',
		name: 'Wydios',
		badges: [badge('b', 'Founder', { provider: 'wydios', ref: 'wydios:b' })]
	};
	const tester = new Tester({ catalog: { providers: [twitch, wydios] } });
	const search = (query: string) => {
		tester.query = query;
		return tester.badgeSections.flatMap(({ badges }) => badges.map(({ title }) => title));
	};

	expect(search('wydi')).toEqual(['Founder']);
	expect(search('partner')).toEqual(['Partner']);
	expect(search('nothing')).toEqual([]);
});

it('only allows resetting and clearing when they change something', () => {
	const role = badge('mod/1', 'Moderator', { slot: 'role' });
	const partner = badge('partner/1', 'Partner');
	const user = {
		user: { ...ada, color: '#FF0000' },
		owned: [],
		badges: [],
		paints: [],
		failed: []
	};
	const tester = new Tester({
		catalog: catalog(role, partner),
		user: { ...user, active: [role.ref, partner.ref] }
	});
	expect([tester.canReset, tester.canClear]).toEqual([false, true]);

	tester.moveBadge(0, 1);
	expect(tester.canReset).toBe(true);
	tester.moveBadge(0, 1);
	expect(tester.canReset).toBe(false);

	tester.clear();
	expect([tester.color, tester.badges, tester.canClear]).toEqual([DEFAULT_COLOR, [], false]);
	expect(tester.blank).toBe(false);
	tester.setName('');
	expect(tester.blank).toBe(true);
	expect(tester.canReset).toBe(true);

	tester.setColor('#ff0000');
	tester.toggleBadge(role);
	tester.toggleBadge(partner);
	expect(tester.canReset).toBe(false);
});

it('wears custom badges together, before the rest, and follows their changes', () => {
	const custom = { id: 'c1', title: 'Mine', description: '', url: 'https://example.org/c1.png' };
	const tester = new Tester({
		catalog: catalog(badge('partner/1', 'Partner')),
		shared: { ...shared, channel: null, badges: [], custom: { badges: [custom], paints: [] } }
	});

	tester.saveCustomBadge({ ...custom, id: 'c2', title: 'Other' });
	for (const found of [tester.badgeSections[0].badges[0], ...tester.customBadgesFound]) {
		tester.toggleBadge(found);
	}
	expect(tester.badges.map(({ ref }) => ref)).toEqual([
		'custom:c1',
		'custom:c2',
		'twitch:partner/1'
	]);
	expect(tester.describe(tester.badges[0]).note).toBe('Custom');

	tester.saveCustomBadge({ ...custom, title: 'Renamed' });
	expect(tester.badges[0].title).toBe('Renamed');

	tester.removeCustom('badges', 'c1');
	expect(tester.badges.map(({ ref }) => ref)).toEqual(['custom:c2', 'twitch:partner/1']);
	expect(tester.toShare().custom.badges.map(({ id }) => id)).toEqual(['c2']);
});

it('shares only the custom items in use unless asked for the rest', () => {
	const custom = { id: 'c1', title: 'Mine', description: '', url: 'https://example.org/c1.png' };
	const paint = { id: 'p1', title: '', design: { color: -16776961, gradients: [], shadows: [] } };
	const tester = new Tester({
		catalog: catalog(),
		shared: {
			...shared,
			channel: null,
			badges: [],
			custom: { badges: [custom, { ...custom, id: 'c2' }], paints: [paint] }
		}
	});

	expect(tester.inactiveCustom).toBe(3);
	expect(tester.toShare().custom).toEqual({ badges: [], paints: [] });

	tester.toggleBadge(tester.customBadges[1]);
	tester.togglePaint(tester.customPaints[0]);

	expect(tester.inactiveCustom).toBe(1);
	expect(tester.toShare().custom).toEqual({ badges: [{ ...custom, id: 'c2' }], paints: [paint] });
	expect(tester.toShare({ inactive: true }).custom).toEqual({
		badges: [custom, { ...custom, id: 'c2' }],
		paints: [paint]
	});
});

it('veils what others created until the visitor accepts it, once per link', () => {
	const custom = {
		id: 'p1',
		title: '',
		design: {
			color: null,
			gradients: [{ ...createLayer('URL'), image_url: 'https://example.org/a.gif' }],
			shadows: []
		}
	};
	const look: SharedLook = { ...shared, badges: [], custom: { badges: [], paints: [custom] } };
	const tester = new Tester({ catalog: catalog(), shared: look });

	expect(tester.veiled).toBe(true);
	expect(tester.customPaintsFound[0].style.image).toContain('blur=');

	tester.unveil();
	expect(tester.customPaintsFound[0].style.image).not.toContain('blur=');
	expect(new Tester({ catalog: catalog(), shared: look }).veiled).toBe(false);
	expect(new Tester({ catalog: catalog() }).veiled).toBe(false);
});

it('shows only animated or static cosmetics when asked', () => {
	const moving = { ...badge('a', 'Moving'), animated: true };
	const still = { ...badge('b', 'Still'), animated: false };
	const unknown = badge('c', 'Unknown');
	const tester = new Tester({ catalog: catalog(moving, still, unknown) }, undefined, {
		format: 'animated'
	});
	const titles = () =>
		tester.badgeSections.flatMap((section) => section.badges.map(({ title }) => title));
	expect(titles()).toEqual(['Moving']);
	tester.format = 'static';
	expect(titles()).toEqual(['Still']);
	tester.format = 'all';
	expect(titles()).toHaveLength(3);
});

it('tells published from unpublished cosmetics when asked', () => {
	const draft = { ...badge('a', 'Draft'), unpublished: true };
	const released = badge('b', 'Released');
	const tester = new Tester({ catalog: catalog(draft, released) });
	const titles = () =>
		tester.badgeSections.flatMap((section) => section.badges.map(({ title }) => title));
	expect(titles()).toEqual(['Draft', 'Released']);
	expect(tester.filtered).toBe(false);
	tester.release = 'published';
	expect(titles()).toEqual(['Released']);
	tester.release = 'unpublished';
	expect(titles()).toEqual(['Draft']);
	expect(tester.filtered).toBe(true);
});

it('reduces what the user owns to what is being worn when asked', () => {
	const [worn, spare, other] = [badge('a', 'Worn'), badge('b', 'Spare'), badge('c', 'Other')];
	const owned = [worn.ref, spare.ref];
	const user = { user: ada, owned, active: [worn.ref], badges: [], paints: [], failed: [] };
	const tester = new Tester({ catalog: catalog(worn, spare, other), user });
	const titles = () => tester.badgeSections.flatMap(({ badges }) => badges.map((b) => b.title));

	tester.usage = 'worn';
	expect(titles()).toEqual(['Worn']);
	tester.toggleBadge(spare);
	expect(titles()).toEqual(['Spare']);

	tester.everything = true;
	expect(titles()).toEqual(['Worn', 'Spare', 'Other']);
	expect(tester.filtered).toBe(false);
});
