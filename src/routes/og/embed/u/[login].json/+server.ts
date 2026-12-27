import type { RequestHandler } from './$types';

import { countOwned, getWorn, canMove } from '#lib/server/preview/worn.ts';
import { embedResponse } from '#lib/server/preview/embed.ts';
import { prepareImage } from '#lib/server/preview/index.ts';
import { createTranslator } from '#lib/server/i18n.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { toHttpError } from '#lib/server/load.ts';
import { userPath } from '#lib/utils/links.ts';
import { getLook } from '#lib/server/look.ts';
import { userImage } from '#lib/seo.ts';

/** Layout of the preview of a user on Discord, linked from their page */
export const GET: RequestHandler = async (event) => {
	const { params, url, locals } = event;
	const { origin, locale } = locals;

	try {
		await limitVisitor(event, 'previews');
		const look = await getLook(params.login, url.searchParams.get('c')?.trim() || null, {
			locale,
			deferMotion: true
		});
		const [worn, owned] = await Promise.all([getWorn(look, locale), countOwned(look, locale)]);
		prepareImage(worn);
		const { name, login, avatar } = look.user!.user;
		const channel = look.channel?.channel;
		const { t } = createTranslator(locale);

		return embedResponse({
			title: name,
			url: origin + userPath(login, channel?.login),
			label: [
				t('section.count_badges', { count: owned.badges }),
				t('section.count_paints', { count: owned.paints })
			].join(' · '),
			color: worn.color,
			avatar,
			picture: origin + userImage(login, channel?.login, canMove(worn) ? 'gif' : 'png'),
			badges: worn.badges.map(({ title }) => title),
			paint: worn.paint?.title ?? null,
			channel: channel ? { name: channel.name, url: origin + userPath(channel.login) } : null,
			twitch: login
		});
	} catch (err) {
		toHttpError(err);
	}
};
