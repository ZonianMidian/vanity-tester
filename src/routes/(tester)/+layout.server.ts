import type { LayoutServerLoad } from './$types';

import { motionUpdates } from '#lib/server/motion.ts';
import { getCatalog } from '#lib/server/cosmetics.ts';
import { isRobot } from '#lib/server/crawlers.ts';
import { pageLocale } from '#lib/server/i18n.ts';

export const load: LayoutServerLoad = async ({ locals, url, request }) => {
	const catalog = await getCatalog(pageLocale({ locals, url }));
	return {
		catalog,
		catalogMotion: isRobot(request) ? [] : motionUpdates(...catalog.providers)
	};
};
