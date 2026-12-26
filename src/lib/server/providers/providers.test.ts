import { computePaintStyle as jiltvStyle } from './jiltv/paint';
import { computePaintStyle as cyexStyle } from './cyextv/paint';
import { afterEach, expect, it, vi } from 'vitest';
import { computePaintStyle } from './7tv/paint';
import twitch from './twitch';
import sevenTv from './7tv';

vi.mock('../redis', () => ({ getRedis: () => null }));
vi.mock('../users', () => ({ findUsers: vi.fn(), resolveUser: vi.fn() }));

const image = 'https://example.org/badge.png';
const user = { id: '1', login: 'ada', name: 'Ada', avatar: null, color: null };

function responses(...fixtures: unknown[]) {
	const fetch = vi.fn();
	for (const fixture of fixtures) fetch.mockResolvedValueOnce(Response.json(fixture));
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

afterEach(() => vi.unstubAllGlobals());

const gqlBadge = (setID: string, version = '1') => ({
	setID,
	version,
	title: setID,
	description: `About ${setID}`,
	imageURL: image
});

it('asks IVR only when Twitch fails', async () => {
	const versions = [{ id: '1', title: 'VIP', description: null, image_url_4x: image }];
	const fetch = responses({ errors: [{ message: 'broken' }] }, { data: [] }, [
		{ set_id: 'vip', versions }
	]);
	const { badges } = await twitch.catalog('backup');
	expect(badges).toEqual([{ id: 'vip/1', title: 'VIP', image, slot: 'role', animated: false }]);
	expect(String(fetch.mock.calls[2][0])).toContain('ivr.fi');
});

it('separates the Twitch badge worn everywhere from the one of a channel', async () => {
	const badges = (...sets: string[]) => sets.map((set) => gqlBadge(set));
	const roles = ['staff', 'broadcaster', 'subscriber'];
	const viewer = {
		data: {
			targetUser: {
				login: 'ada',
				selectedBadge: gqlBadge('partner'),
				displayBadges: badges(...roles, 'premium')
			},
			channelViewer: {
				earnedBadges: badges(...roles, 'artist-badge', 'partner', 'premium', 'campaign-1')
			}
		}
	};
	responses(viewer, viewer);
	const global = await twitch.user!(user, 'en');
	const local = await twitch.channelUser!(user, user, 'en');
	expect(global.activeBadges).toEqual(['staff/1', 'partner/1']);
	expect(global.extraBadges?.map(({ id }) => id)).toEqual(['staff/1', 'partner/1', 'premium/1']);
	expect(local.active).toEqual(['staff/1', 'broadcaster/1', 'subscriber/1', 'premium/1']);
	expect(local.badges.map(({ id }) => id)).toEqual([
		'broadcaster/1',
		'subscriber/1',
		'artist-badge/1',
		'campaign-1/1'
	]);
});

it('shows the Twitch badges of a banned account', async () => {
	const targetUser = {
		login: 'ada',
		selectedBadge: gqlBadge('partner'),
		displayBadges: [gqlBadge('premium')]
	};
	const viewer = { targetUser, channelViewer: null, activeChannel: { id: '1' } };
	responses(
		{ data: { ...viewer, activeUser: null } },
		{ data: { ...viewer, activeUser: { id: '1' } } }
	);
	const { extraBadges, activeBadges } = await twitch.user!(user, 'en');
	expect(extraBadges?.map(({ id }) => id)).toEqual(['premium/1', 'partner/1']);
	expect(activeBadges).toEqual(['partner/1']);
	await expect(twitch.user!(user, 'en')).rejects.toMatchObject({ status: 502 });
});

it('distinguishes a missing 7TV account from a broken response', async () => {
	responses({ data: { users: { userByConnection: null } } }, { data: { users: {} } });
	expect(await sevenTv.user!(user, 'en')).toEqual({});
	await expect(sevenTv.user!(user, 'en')).rejects.toMatchObject({
		name: 'ProviderError',
		status: 502
	});
});

it('only wears the 7TV cosmetics that the subscription still allows', async () => {
	const owned = {
		paints: [{ to: { paint: { id: 'p' } } }],
		badges: [{ to: { badge: { id: 'b' } } }]
	};
	const account = {
		style: { activePaint: { id: 'p' }, activeBadge: { id: 'b' } },
		inventory: owned,
		usable: { paints: [], badges: owned.badges }
	};
	responses({ data: { users: { userByConnection: account } } });
	expect(await sevenTv.user!(user, 'en')).toEqual({
		badges: ['b'],
		paints: ['p'],
		activeBadges: ['b'],
		activePaint: null
	});
});

it('tells the retired badges and the draft paints of 7TV apart', async () => {
	const images = [{ url: 'https://cdn.7tv.app/badge/b/4x.webp', frameCount: 1 }];
	const badges = ['PAWS', 'Moderator, V2', 'Helper (old)'].map((id) => ({
		id,
		name: id,
		description: null,
		images
	}));
	const owners = {
		'Honey Lemon': 5,
		'Zen Garden oA ': undefined,
		'Lava S': undefined,
		'Old Lava': 50,
		'Rose Gold': 34589,
		'Beta Tester': 24821,
		'Design NNYS 2023': 34,
		New: undefined
	};
	const paints = Object.keys(owners).map((id) => ({
		id,
		name: id,
		data: { layers: [], shadows: [] }
	}));
	responses(
		{ data: { badges: { badges }, paints: { paints } } },
		{
			badges: [{ id: 'PAWS', count: 5 }],
			paints: Object.entries(owners).map(([id, count]) => ({ id, count }))
		}
	);
	vi.resetModules();
	const { default: fresh } = await import('./7tv');
	const source = await fresh.catalog('en');
	const unpublished = (items: { title: string; unpublished?: boolean }[] = []) =>
		items.filter((item) => item.unpublished).map(({ title }) => title);
	expect(unpublished(source.badges)).toEqual(['Moderator, V2', 'Helper (old)']);
	expect(unpublished(source.paints)).toEqual([
		'Honey Lemon',
		'Zen Garden oA ',
		'Lava S',
		'Old Lava'
	]);
});

it('stacks the last 7TV layer on top and multiplies the alpha of each layer independently', () => {
	const style = computePaintStyle({
		layers: [
			{
				opacity: 0.5,
				ty: { __typename: 'PaintLayerTypeSingleColor', color: { hex: '#12345680' } }
			},
			{
				opacity: 0.5,
				ty: {
					__typename: 'PaintLayerTypeLinearGradient',
					angle: 90,
					repeating: true,
					stops: [
						{ at: 0, color: { hex: '#000000' } },
						{ at: 1, color: { hex: '#FFFFFF' } }
					]
				}
			},
			{
				opacity: 1,
				ty: {
					__typename: 'PaintLayerTypeImage',
					images: [
						{ url: 'https://cdn.7tv.app/static.webp', scale: 1, frameCount: 1 },
						{ url: 'https://cdn.7tv.app/animated.webp', scale: 1, frameCount: 2 }
					]
				}
			}
		],
		shadows: [{ color: { hex: '#FFEEDD' }, offsetX: 1, offsetY: -2, blur: 3 }]
	});
	expect(style).toEqual({
		image: 'url("https://wsrv.nl/?n=-1&url=https://cdn.7tv.app/animated.webp"), repeating-linear-gradient(90deg, #00000080 0%, #FFFFFF80 100%), linear-gradient(#12345640, #12345640)',
		filter: 'drop-shadow(#FFEEDD 1px -2px 3px)',
		opacity: null
	});
});

it('keeps unsafe values of other sites out of the CSS of their paints', () => {
	const color = '#FFFFFF;display:none';
	const files = [{ url: 'https://cdn.cyex.tv/a");display:none/4x.webp' }];
	const images = ['https://cdn.7tv.app.evil.com/1.webp', 'https://cdn.7tv.app/1");display:none'];

	const styles = [
		computePaintStyle({
			layers: [
				{
					opacity: 1,
					ty: { __typename: 'PaintLayerTypeSingleColor', color: { hex: color } }
				},
				{
					opacity: 1,
					ty: {
						__typename: 'PaintLayerTypeImage',
						images: images.map((url) => ({ url, scale: 1, frameCount: 1 }))
					}
				}
			],
			shadows: [{ color: { hex: color }, offsetX: 1, offsetY: 0, blur: 0 }]
		}),
		jiltvStyle(
			{ shadows: [{ x: 0, y: 0, blur: 2, color }], stroke: null, fallback: color },
			{ url: 'https://cdn.jiltv.app/a");display:none', still: '' }
		),
		cyexStyle({
			id: 'a',
			name: 'a',
			kind: 'IMAGE',
			angle: 0,
			repeat: false,
			shape: 'CIRCLE',
			color,
			stops: [],
			shadows: [{ x: 0, y: 0, radius: 2, color }],
			image: { animated: false, files }
		})
	];

	expect(JSON.stringify(styles)).not.toContain('display');
});
