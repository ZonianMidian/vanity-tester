import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Satorino';
const API = 'https://satorino.satos.cc/api/v2';
const PERSONAL = 'custom';
const SLOTS = ['owner', 'dev', 'tester', 'founder', 'supporter', PERSONAL];

interface Feed {
	badges: Record<string, { name: string; pickerName?: string; image3x: string }>;
	/** Worn badges, without the ones their users hide */
	users: Record<string, string[]>;
}

interface UserBadge {
	id: string;
	/** Designs of the badge. Personal ones have none */
	versions?: { id: string }[];
}

async function userBadges(id: string, list: 'badges' | 'equipped'): Promise<UserBadge[]> {
	const { badges } = await requestJson<{ badges: UserBadge[] }>(
		NAME,
		`${API}/users/${id}/${list}`
	);
	if (!Array.isArray(badges)) throw new ProviderError(NAME, 502);
	return badges;
}

/** Badges with several designs (`dev`, `dev-v2`) only let one be worn, and personal ones share a slot */
function slotOf(id: string): string {
	const group = id.replace(/-v\d+$/, '');
	if (/^tier\d+$/.test(group)) return 'supporter';
	return SLOTS.includes(group) ? group : PERSONAL;
}

export default defineProvider({
	id: 'satorino',
	name: NAME,
	website: 'https://satorino.satos.cc',
	detectMotion: ['badge'],
	logo: '/logos/satorino.svg',
	slots: SLOTS,
	async catalog() {
		const { badges, users } = await requestJson<Feed>(NAME, `${API}/badges`);
		if (!badges || !users) throw new ProviderError(NAME, 502);

		const owners = Object.entries(users);

		return {
			badges: Object.entries(badges).map(([id, { name, pickerName, image3x }]) => ({
				id,
				title: pickerName ?? name,
				image: image3x,
				slot: slotOf(id),
				users: owners.flatMap(([user, worn]) => (worn.includes(id) ? user : []))
			}))
		};
	},
	async user({ id }) {
		try {
			const [owned, worn] = await Promise.all([
				userBadges(id, 'badges'),
				userBadges(id, 'equipped')
			]);

			return {
				badges: owned.flatMap((badge) =>
					badge.versions?.length ? badge.versions.map((version) => version.id) : badge.id
				),
				activeBadges: worn.map((badge) => badge.id)
			};
		} catch (error) {
			if (error instanceof ProviderError && error.status === 404) return {};
			throw error;
		}
	}
});
