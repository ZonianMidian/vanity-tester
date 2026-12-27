import type { LinkPreview } from '#lib/seo.ts';

const DISCORD = /discordbot/i;
const CHATTERINO = /chatterino/i;
/** They show the first frame at most, and some reject files as big as a GIF */
const STILL_PREVIEWS = /whatsapp|facebookexternalhit|facebot|linkedinbot/i;
const ROBOT = /bot\b|crawler|spider|whatsapp|facebookexternalhit|chatterino/i;

const agentOf = (request: Request): string => request.headers.get('user-agent') ?? '';

/** They wait for the whole answer, so nothing should be streamed to them */
export const isRobot = (request: Request): boolean => ROBOT.test(agentOf(request));

/** Images accepted by the site that asks for the preview of a link */
export function linkPreview(request: Request): LinkPreview | null {
	const agent = agentOf(request);
	if (DISCORD.test(agent)) return 'moving';
	if (CHATTERINO.test(agent)) return 'small';
	return STILL_PREVIEWS.test(agent) ? 'still' : null;
}
