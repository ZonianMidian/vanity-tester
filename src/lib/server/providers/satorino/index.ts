import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'Satorino';

interface Response {
	badges: Record<string, { name: string; pickerName?: string; image3x: string }>;
	users: Record<string, string[]>;
}

/** Each badge has several designs (`dev`, `dev-v2`) and only one of them can be worn */
function slotOf(id: string): string {
	const group = id.replace(/-v\d+$/, '');
	return /^tier\d+$/.test(group) ? 'supporter' : group;
}

export default defineProvider({
	id: 'satorino',
	name: NAME,
	website: 'https://satorino.satos.cc',
	detectMotion: ['badge'],
	logo: '/logos/satorino.svg',
	slots: ['owner', 'dev', 'tester', 'founder', 'supporter'],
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
