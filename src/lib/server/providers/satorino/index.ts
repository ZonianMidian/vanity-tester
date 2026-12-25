import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Satorino';
const PERSONAL = 'custom';
const SLOTS = ['owner', 'dev', 'tester', 'founder', 'supporter', PERSONAL];

interface Response {
	badges: Record<string, { name: string; pickerName?: string; image3x: string }>;
	users: Record<string, string[]>;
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
		const { badges, users } = await requestJson<Response>(
			NAME,
			'https://satorino.satos.cc/api/badges/v2'
		);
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
	}
});
