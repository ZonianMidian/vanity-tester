import type { LayoutServerLoad } from './$types';

import { readPreferences } from '#lib/tools/preferences.svelte.ts';
import { motionUpdates } from '#lib/server/motion.ts';
import { getCatalog } from '#lib/server/cosmetics.ts';
import { pageLocale } from '#lib/server/i18n.ts';

export const load: LayoutServerLoad = async ({ cookies, locals, url }) => {
	const catalog = await getCatalog(pageLocale({ locals, url }));
	return {
		preferences: readPreferences((name) => cookies.get(name)),
		catalog,
		catalogMotion: motionUpdates(...catalog.providers)
	};
};
