import { ProviderError, requestJson, request } from '#lib/server/http.ts';
import { type CatalogBadge, defineProvider } from '../types';
import { shared } from '#lib/server/cache.ts';

const NAME = 'Betterino';
const API = 'https://api.ddrx.at/v1';

interface Artwork {
	url: string;
	animated_image_url?: string | null;
	active: number;
}

/** Upgrade level of a badge, each one has its own image */
interface Tomoe extends Artwork {
	level: number;
	unlocked?: boolean;
}

interface Collector extends Artwork {
	id: number;
	name: string;
	min_count: number;
}

interface Catalog {
	badges: {
		description: string | null;
		variants: { id: number; name: string; tomoe_levels: Tomoe[] }[];
	}[];
	collector_tiers: Collector[];
}

interface Members {
	users: Record<string, unknown>;
}

interface Profile {
	data: {
		badges: { user_badge_id: number; variant_id: number; tomoe_levels: Tomoe[] }[];
		selected_badge:
			| { selected_type: 'user_badge'; user_badge_id: number; display_tomoe_level: number }
			| { selected_type: 'collector_badge'; id: number }
			| null;
		collection_progress?: { effective_maxed_count: number };
	};
}

const tomoeId = (variant: number, level: number): string => `${variant}/${level}`;
const collectorId = (id: number): string => `collector/${id}`;

const toArtwork = ({ url, animated_image_url, active }: Artwork) => ({
	image: animated_image_url || url,
	unpublished: !active
});

/** The catalog announces collector badges before uploading their image */
const isUploaded = ({ url }: Artwork): Promise<boolean> =>
	request(url, { method: 'HEAD' }).then(
		({ status }) => status !== 404,
		() => true
	);

const catalog = shared('betterino:catalog', async () => {
	const data = await requestJson<Catalog>(NAME, `${API}/badges/catalog`);
	if (!Array.isArray(data?.badges) || !Array.isArray(data.collector_tiers)) {
		throw new ProviderError(NAME, 502);
	}

	const uploaded = await Promise.all(data.collector_tiers.map(isUploaded));
	return { ...data, collector_tiers: data.collector_tiers.filter((_, index) => uploaded[index]) };
});

const members = shared('betterino:members', async () => {
	const { users } = await requestJson<Members>(NAME, `${API}/badges/all`);
	if (!users) throw new ProviderError(NAME, 502);
	return Object.keys(users);
});

export default defineProvider({
	id: 'betterino',
	name: NAME,
	website: 'https://betterino.ddrx.at',
	detectMotion: ['badge'],
	logo: '/logos/betterino.webp',
	async catalog() {
		const { badges, collector_tiers } = await catalog.renew();

		const variants = badges.flatMap(({ description, variants }) =>
			variants.flatMap(({ id, name, tomoe_levels }) => {
				const [title, details = description] = name.split(': ');
				return tomoe_levels.map((tomoe): CatalogBadge => ({
					id: tomoeId(id, tomoe.level),
					title: `${title} (Tomoe ${tomoe.level})`,
					description: details || undefined,
					...toArtwork(tomoe)
				}));
			})
		);
		const collectors = collector_tiers.map((tier): CatalogBadge => ({
			id: collectorId(tier.id),
			title: tier.name,
			...toArtwork(tier)
		}));

		return {
			badges: [...variants, ...collectors].filter(({ image }) =>
				image?.startsWith('https://')
			)
		};
	},
	async user({ id }) {
		if (!(await members.get()).includes(id)) return {};

		const [{ data }, { collector_tiers }] = await Promise.all([
			requestJson<Profile>(NAME, `${API}/user/${encodeURIComponent(id)}`),
			catalog.get()
		]);
		if (!Array.isArray(data?.badges)) throw new ProviderError(NAME, 502);

		const { badges, selected_badge: selected, collection_progress } = data;
		const maxed = collection_progress?.effective_maxed_count ?? 0;

		const active: string[] = [];
		if (selected?.selected_type === 'collector_badge') active.push(collectorId(selected.id));
		if (selected?.selected_type === 'user_badge') {
			const worn = badges.find((badge) => badge.user_badge_id === selected.user_badge_id);
			if (worn) active.push(tomoeId(worn.variant_id, selected.display_tomoe_level));
		}

		return {
			badges: [
				...badges.flatMap(({ variant_id, tomoe_levels }) =>
					tomoe_levels
						.filter(({ unlocked }) => unlocked)
						.map(({ level }) => tomoeId(variant_id, level))
				),
				...collector_tiers
					.filter(({ min_count }) => min_count <= maxed)
					.map(({ id }) => collectorId(id))
			],
			activeBadges: active
		};
	}
});
