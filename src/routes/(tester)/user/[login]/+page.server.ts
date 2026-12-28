import type { PageServerLoad } from './$types';

import { countOwned, getWorn, canMove } from '#lib/server/preview/worn.ts';
import { readChannel, userPath } from '#lib/utils/links.ts';
import { motionUpdates } from '#lib/server/motion.ts';
import { submitPage } from '#lib/server/indexnow.ts';
import { toHttpError } from '#lib/server/load.ts';
import { isRobot } from '#lib/server/crawlers.ts';
import { pageLocale } from '#lib/server/i18n.ts';
import { getLook } from '#lib/server/look.ts';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, url, locals, request }) => {
	const channelName = readChannel(url);
	const locale = pageLocale({ locals, url });

	const look = await getLook(params.login, channelName, {
		locale,
		deferMotion: true
	}).catch(toHttpError);

	const login = look.user!.user.login;
	const channelLogin = look.channel?.channel.login ?? channelName;

	if (params.login !== login || channelName !== channelLogin || url.searchParams.has('c')) {
		// An ID or a former login can point to another login later
		const onlyCase =
			params.login.toLowerCase() === login &&
			(channelName?.toLowerCase() ?? null) === channelLogin;
		redirect(onlyCase ? 308 : 307, userPath(login, channelLogin, url));
	}

	const [worn, owned] = await Promise.all([getWorn(look, locale), countOwned(look, locale)]);
	// Without any, the page asks not to be indexed
	if (owned.badges || owned.paints) submitPage(userPath(login));

	return {
		...look,
		movingPreview: canMove(worn),
		worn: {
			badges: worn.badges.map(({ title, image }) => ({ name: title, image })),
			paint: worn.paint?.title ?? null
		},
		owned,
		lookMotion: isRobot(request) ? [] : motionUpdates(look.user, look.channel),
		missingChannel: channelName && !look.channel ? channelName : null
	};
};
