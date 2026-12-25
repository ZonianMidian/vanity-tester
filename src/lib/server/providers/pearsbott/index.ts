import { type CatalogBadge, defineProvider, type KnownUser } from '../types';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { shared } from '#lib/server/cache.ts';

const NAME = 'Pearsbott';

interface Award {
	url: string;
	users: string[];
}

interface Response {
	badges: { id: string; title: string; url: string }[];
	badge: { url: string };
	users: string[];
	tiers: Award[];
	founder: Award;
	founderAlt: Award;
	show: Record<string, string[]>;
	roles: Record<string, Record<string, string>>;
}

/** Any combination of them can be worn at once, so each one has its own slot */
const slots = [
	'owner',
	'superadmin',
	'admin',
	'botmod',
	'supporter',
	'pink',
	'gold',
	'diamond',
	'prism',
	'topdonor',
	'founder',
	'founderalt',
	'translator',
	'translatoralt',
	'base'
];

const data = shared('pearsbott:badges', async () => {
	const response = await requestJson<Response>(NAME, 'https://pears.fyi/api/badges/supporters');
	if (!Array.isArray(response?.badges) || !response.show) throw new ProviderError(NAME, 502);
	return response;
});

const toBadge = ({ id, title, url }: Response['badges'][number]) => ({
	id,
	title,
	image: url,
	slot: slots.includes(id) ? id : 'base'
});

export default defineProvider({
	id: 'pearsbott',
	name: NAME,
	website: 'https://pears.fyi',
	detectMotion: ['badge'],
	logo: '/logos/pearsbott.svg',
	slots,
	async catalog() {
		const { badges, badge, users, tiers, founder, founderAlt, show, roles } =
			await data.renew();

		const awards = [...(tiers ?? []), founder, founderAlt].filter((award) => !!award);
		const ranked = new Set((tiers ?? []).flatMap((tier) => tier.users));
		const plain = (users ?? []).filter((user) => !ranked.has(user));
		if (badge) awards.push({ url: badge.url, users: plain });

		const listed = badges.map((item): CatalogBadge => {
			const given = awards
				.filter(({ url }) => url === item.url)
				.flatMap(({ users }) => users);
			const chosen = Object.keys(show).filter((user) => show[user].includes(item.id));
			const managers = Object.values(roles ?? {}).flatMap((channel) =>
				Object.keys(channel).filter((user) => channel[user] === item.id)
			);
			const owners = new Set([...given, ...chosen]);

			return {
				...toBadge(item),
				users: [...owners],
				count: owners.union(new Set(managers)).size
			};
		});

		return {
			badges: listed,
			users: Object.fromEntries(
				Object.entries(show).map(([user, active]): [string, KnownUser] => [
					user,
					{ active }
				])
			)
		};
	},
	async channelUser(channel, { id }) {
		const { badges, roles, show } = await data.get();
		const role = badges.find((badge) => badge.id === roles?.[channel.id]?.[id]);
		if (!role) return { badges: [], active: [] };

		return { badges: [toBadge(role)], active: show[id] ? [] : [role.id] };
	}
});
