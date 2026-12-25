import type { PageServerLoad } from './$types';

import { getWorn, canMove } from '#lib/server/preview/worn.ts';
import { readChannel, userPath } from '#lib/utils/links.ts';
import { motionUpdates } from '#lib/server/motion.ts';
import { toHttpError } from '#lib/server/load.ts';
import { pageLocale } from '#lib/server/i18n.ts';
import { getLook } from '#lib/server/look.ts';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, url, locals }) => {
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

	const worn = await getWorn(look, locale);

	return {
		...look,
		movingPreview: canMove(worn),
		wearing: [
			...worn.badges.map(({ title, image }) => ({ name: title, image })),
			...(worn.paint ? [{ name: worn.paint.title }] : [])
		],
		lookMotion: motionUpdates(look.user, look.channel),
		missingChannel: channelName && !look.channel ? channelName : null
	};
};
