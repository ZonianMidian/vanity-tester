import { type ChannelSource, type BadgeInput, defineProvider, type KnownUser } from '../types';
import { ProviderError, requestJson } from '#lib/server/http.ts';
import { profiles, cached, shared } from '#lib/server/cache.ts';
import { findUsers } from '#lib/server/users.ts';
import { parseColor } from '#lib/cosmetics.ts';

const NAME = 'FrankerFaceZ';
const API = 'https://api.frankerfacez.com/v1';

type Images = Record<string, string>;

interface FfzBadge {
	id: number;
	title: string;
	color: string;
	urls: Images;
}

interface Badges {
	badges: FfzBadge[];
	users: Record<string, number[]>;
}

interface Room {
	moderator_badge: string | null;
	mod_urls: Images | null;
	vip_badge: Images | null;
	user_badges: Record<string, string[]> | null;
	user_badge_ids: Record<string, number[]> | null;
}

function largest(images: Images | null) {
	return Object.values(images ?? {})
		.filter((url) => url?.startsWith('https://'))
		.at(-1);
}

function toBadge({ id, title, color, urls }: FfzBadge): BadgeInput {
	return {
		id: String(id),
		title,
		color: parseColor(color) ?? undefined,
		image: largest(urls) ?? `https://cdn.frankerfacez.com/badge/${id}/4`,
		slot: id === 2 ? 'bot' : 'base',
		// FrankerFaceZ badges are always still images
		animated: false
	};
}

const globals = shared('ffz:badges', async () => {
	const data = await requestJson<Badges>(NAME, `${API}/badges/ids`);
	if (!Array.isArray(data?.badges) || !data.users) throw new ProviderError(NAME, 502);
	return data;
});

/** Both lists describe the same owners. Resolve logins only when IDs are missing */
async function findOwners(
	ids: Record<string, number[]>,
	logins: Record<string, string[]>
): Promise<Record<string, string[]>> {
	const owners = Object.fromEntries(
		Object.entries(ids).map(([badge, users]) => [badge, users.map(String)])
	);

	for (const [badge, names] of Object.entries(logins)) {
		if (names.length <= (owners[badge]?.length ?? 0)) continue;

		const found = await findUsers(names);
		const listed = [...found.values()].map((user) => user.id);
		owners[badge] = [...new Set([...(owners[badge] ?? []), ...listed])];
	}

	return owners;
}

const room = (id: string) =>
	cached(`ffz:channel:${id}`, profiles.user, async () => {
		try {
			const data = await requestJson<{ room: Room }>(NAME, `${API}/room/id/${id}`);
			if (!data?.room) throw new ProviderError(NAME, 502);
			const { moderator_badge, mod_urls, vip_badge, user_badges, user_badge_ids } = data.room;
			return {
				moderator: largest(mod_urls) ?? moderator_badge,
				vip: largest(vip_badge),
				users: await findOwners(user_badge_ids ?? {}, user_badges ?? {})
			};
		} catch (error) {
			if (error instanceof ProviderError && error.status === 404) return null;
			throw error;
		}
	});

export default defineProvider({
	id: 'ffz',
	name: NAME,
	website: 'https://frankerfacez.com',
	logo: '/logos/ffz.svg',
	order: 3,
	slots: ['bot', 'base'],
	async catalog() {
		const data = await globals.renew();
		const users: Record<string, KnownUser> = {};
		const developers = data.users[1] ?? [];
		const subwoofers = data.users[4] ?? [];
		if (!Array.isArray(developers) || !Array.isArray(subwoofers))
			throw new ProviderError(NAME, 502);
		for (const user of [...developers, ...subwoofers]) users[user] = { active: [] };

		const badges = data.badges.map((badge) => {
			const { id } = badge;
			const listed = data.users[id] ?? [];
			if (!Array.isArray(listed)) throw new ProviderError(NAME, 502);
			for (const user of listed) users[user]?.active?.push(String(id));
			const owners = new Set(listed);
			if (id === 3 || id === 4) {
				for (const user of developers) owners.add(user);
			}
			if (id === 3) {
				for (const user of subwoofers) owners.add(user);
			}
			return { ...toBadge(badge), users: [...owners].map(String) };
		});
		return { badges, users };
	},
	async channel({ id }) {
		const data = await room(id);
		const overrides: ChannelSource['overrides'] = {};
		if (data?.moderator?.startsWith('https://'))
			overrides['twitch:moderator/1'] = { image: data.moderator, color: '#00AD03' };
		if (data?.vip) overrides['twitch:vip/1'] = { image: data.vip };
		return { overrides };
	},
	async channelUser(channel, { id }) {
		const data = await room(channel.id);
		const owned = Object.entries(data?.users ?? {}).flatMap(([badge, users]) =>
			users.includes(id) ? badge : []
		);
		if (!owned.length) return { badges: [], active: [] };

		const { badges } = await globals.get();
		return {
			badges: badges.map(toBadge).filter((badge) => owned.includes(badge.id)),
			active: owned
		};
	}
});
