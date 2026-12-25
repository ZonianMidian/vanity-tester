import { ProviderError, requestJson } from '#lib/server/http.ts';
import { type BadgeInput, defineProvider } from '../types';
import { shared } from '#lib/server/cache.ts';

const NAME = 'Enhancer';
const API = 'https://api.enhancer.at/v1/channel/twitch';

interface EnhancerBadge {
	id: string;
	name: string;
	description: string;
	images: Record<string, string>;
	users?: number;
	shown?: boolean;
}

interface Response {
	badges: EnhancerBadge[];
	nextCursor?: string | null;
}

async function ask(path: string): Promise<Response> {
	const data = await requestJson<Response>(NAME, `${API}/${path}`).catch((err) => {
		if (err instanceof ProviderError && err.status === 404) return { badges: [] };
		throw err;
	});
	if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);
	return data;
}

async function list(channel: string): Promise<EnhancerBadge[]> {
	const badges: EnhancerBadge[] = [];
	let cursor: string | null | undefined;

	do {
		const query = new URLSearchParams({ limit: '100', ...(cursor && { cursor }) });
		const page = await ask(`${channel}/badges?${query}`);
		badges.push(...page.badges);
		cursor = page.badges.length ? page.nextCursor : null;
	} while (cursor);

	return badges;
}

const globals = shared('enhancer:global', () => list('global'));

const toBadge = (
	{ id, name, description, images, users }: EnhancerBadge,
	slot: 'base' | 'channel'
): BadgeInput => ({
	id,
	title: name,
	description: description && description !== name ? description : undefined,
	image: images['4x'],
	slot,
	count: users
});

const idsOf = (badges: EnhancerBadge[]): string[] => badges.map(({ id }) => id);

export default defineProvider({
	id: 'enhancer',
	name: NAME,
	website: 'https://enhancer.at',
	detectMotion: ['badge'],
	logo: '/logos/enhancer.svg',
	slots: ['base', 'channel'],
	async catalog() {
		return { badges: (await globals.renew()).map((badge) => toBadge(badge, 'base')) };
	},
	async user({ id }) {
		const { badges } = await ask(`global/users/${id}?badges=all`);
		return { badges: idsOf(badges), activeBadges: idsOf(badges.filter(({ shown }) => shown)) };
	},
	async channel({ id }) {
		return { badges: (await list(id)).map((badge) => toBadge(badge, 'channel')) };
	},
	async channelUser(channel, { id }) {
		const [{ badges }, everywhere] = await Promise.all([
			ask(`${channel.id}/users/${id}?badges=all`),
			globals.get()
		]);
		const global = new Set(idsOf(everywhere));

		return {
			badges: badges
				.filter((badge) => !global.has(badge.id))
				.map((badge) => toBadge(badge, 'channel')),
			active: idsOf(badges.filter(({ shown }) => shown)),
			complete: true
		};
	}
});
