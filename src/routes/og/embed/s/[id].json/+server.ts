import type { UserReference } from '#lib/types/cosmetics.ts';
import type { RequestHandler } from './$types';

import { embedResponse } from '#lib/server/preview/embed.ts';
import { prepareImage } from '#lib/server/preview/index.ts';
import { createTranslator } from '#lib/server/i18n.ts';
import { getShare } from '#lib/server/shares/index.ts';
import { canMove } from '#lib/server/preview/worn.ts';
import { limitVisitor } from '#lib/server/limit.ts';
import { resolveUser } from '#lib/server/users.ts';
import { toHttpError } from '#lib/server/load.ts';
import { userPath } from '#lib/utils/links.ts';
import { shareImage } from '#lib/seo.ts';

/** Layout of the preview of a shared look on Discord, linked from its page */
export const GET: RequestHandler = async (event) => {
	const { params, locals } = event;
	const { origin } = locals;

	const person = (user: UserReference | null) =>
		user && { name: user.name, url: origin + userPath(user.login) };

	try {
		await limitVisitor(event, 'previews');
		const shared = await getShare(params.id);
		prepareImage(shared);
		const { id, name, color, badges, paint, user, channel, createdAt } = shared;
		const owner = user && (await resolveUser(`id:${user.id}`).catch(() => null));

		return embedResponse({
			title: createTranslator(locals.locale).t('seo.share.title', { name }),
			url: `${origin}/s/${id}`,
			label: null,
			color,
			avatar: owner?.avatar ?? null,
			picture: origin + shareImage(id, canMove(shared) ? 'gif' : 'png'),
			badges: badges.map(({ title }) => title),
			paint: paint?.title ?? null,
			owner: person(user),
			channel: person(channel),
			createdAt,
			twitch: user?.login ?? null
		});
	} catch (err) {
		toHttpError(err);
	}
};
