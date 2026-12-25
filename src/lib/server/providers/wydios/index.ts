import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Wydios';
const API = 'https://api.wydios.de';

interface ResponseData {
	error: boolean;
	data: {
		activeBadgeId?: number | null;
		badges: {
			id: number;
			name: string;
			description: string;
			urls: Record<string, string>;
			stats?: { total_users: number };
		}[];
	};
}

async function list(path: string) {
	const result = await requestJson<ResponseData>(NAME, `${API}/${path}`);
	if (result?.error || !Array.isArray(result?.data?.badges)) throw new ProviderError(NAME, 502);
	const { badges, activeBadgeId } = result.data;
	return {
		badges: badges
			.map(({ id, name, description, urls, stats }) => ({
				id: String(id),
				title: name,
				description,
				image: urls?.['72'],
				count: stats?.total_users
			}))
			.filter(({ image }) => image?.startsWith('https://')),
		activeBadgeId
	};
}

export default defineProvider({
	id: 'wydios',
	name: NAME,
	website: 'https://wydios.de',
	detectMotion: ['badge'],
	logo: '/logos/wydios.svg',
	async catalog() {
		const { badges } = await list('badges');
		return { badges };
	},
	async user({ id }) {
		try {
			const { badges, activeBadgeId } = await list(
				`user/get/badges?platform=twitch&platform_id=${encodeURIComponent(id)}`
			);
			return {
				extraBadges: badges,
				activeBadges: activeBadgeId == null ? [] : [String(activeBadgeId)]
			};
		} catch (error) {
			if (error instanceof ProviderError && error.status === 404) return {};
			throw error;
		}
	}
});
