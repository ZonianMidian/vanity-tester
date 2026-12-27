import type { PageServerLoad } from './$types';

import { getOptionalLook } from '#lib/server/shares/resolve.ts';
import { getShare } from '#lib/server/shares/index.ts';
import { canMove } from '#lib/server/preview/worn.ts';
import { motionUpdates } from '#lib/server/motion.ts';
import { toHttpError } from '#lib/server/load.ts';
import { isRobot } from '#lib/server/crawlers.ts';
import { pageLocale } from '#lib/server/i18n.ts';

export const load: PageServerLoad = async ({ params, url, locals, request }) => {
	try {
		const shared = await getShare(params.id);
		const look = await getOptionalLook(
			shared.user && `id:${shared.user.id}`,
			shared.channel && `id:${shared.channel.id}`,
			{ locale: pageLocale({ locals, url }), deferMotion: true }
		);

		return {
			shared,
			...look,
			movingPreview: canMove(shared),
			lookMotion: isRobot(request) ? [] : motionUpdates(look.user, look.channel)
		};
	} catch (err) {
		toHttpError(err);
	}
};
