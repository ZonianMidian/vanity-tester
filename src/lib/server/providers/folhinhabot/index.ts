import { ProviderError, requestJson } from '#lib/server/http.ts';
import { defineProvider } from '../types';

const NAME = 'FolhinhaBot';

interface Member {
	userid: string;
	isFounder?: boolean;
	badge?: string;
}

interface Members {
	badges: Record<string, Record<string, string>>;
	dev: Member[];
	admins: Member[];
	plus: Member[];
}

function titleOf(id: string): string {
	const months = /^sub(\d+)m$/.exec(id)?.[1];
	if (months) return `FolhinhaBot Plus (${months} months)`;

	const titles: Record<string, string> = {
		dev: 'FolhinhaBot Developer',
		admin: 'FolhinhaBot Admin',
		founder: 'FolhinhaBot Plus (Founder)'
	};
	return titles[id] ?? 'FolhinhaBot Plus';
}

function ownersOf(id: string, { dev, admins, plus }: Members): Member[] {
	if (id === 'dev') return dev ?? [];
	if (id === 'admin') return admins ?? [];
	if (id === 'founder') return plus.filter(({ isFounder }) => isFounder);
	return plus.filter(({ badge = 'sub' }) => badge === id);
}

export default defineProvider({
	id: 'folhinhabot',
	name: NAME,
	website: 'https://folhinhabot.com',
	detectMotion: ['badge'],
	logo: '/logos/folhinhabot.webp',
	async catalog() {
		const data = await requestJson<Members>(NAME, 'https://api.folhinhabot.com/plus');
		if (!data?.badges || !Array.isArray(data.plus)) throw new ProviderError(NAME, 502);

		return {
			badges: Object.entries(data.badges)
				.filter(([, images]) => images?.['3']?.startsWith('https://'))
				.map(([id, images]) => ({
					id,
					title: titleOf(id),
					image: images['3'],
					users: ownersOf(id, data).map(({ userid }) => userid)
				}))
		};
	}
});
