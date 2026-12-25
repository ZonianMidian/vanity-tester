import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'JilChat';
const API = 'https://api.jil.chat/v1/badges';

interface JilBadge {
	slug: string;
	name: string;
	image_url: string;
	visible?: boolean;
	users?: unknown[];
}

async function list(path: string) {
	const data = await requestJson<JilBadge[]>(NAME, `${API}${path}`);
	if (!Array.isArray(data)) throw new ProviderError(NAME, 502);
	return data.filter(({ image_url }) => image_url?.startsWith('https://'));
}

function badge({ slug, name, image_url, users }: JilBadge) {
	return { id: slug, title: name, image: image_url, count: users?.length };
}

export default defineProvider({
	id: 'jilchat',
	name: NAME,
	website: 'https://jil.chat',
	detectMotion: ['badge'],
	logo: '/logos/jilchat.svg',
	async catalog() {
		return { badges: (await list('')).map(badge) };
	},
	async user({ id }) {
		const data = await list(`/user/${id}/all`);
		const active = data.find(({ visible }) => visible === true);
		return { extraBadges: data.map(badge), activeBadges: active ? [active.slug] : [] };
	}
});
