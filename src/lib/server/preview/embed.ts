import { wornLines, clip } from '#lib/summary.ts';
import { SITE_NAME } from '#lib/seo.ts';

/**
 * Layout for the links shared on Discord, which replaces the usual preview.
 * https://docs.discord.com/developers/link-previews/component-embeds
 */
const Type = {
	row: 1,
	button: 2,
	section: 9,
	text: 10,
	thumbnail: 11,
	gallery: 12,
	container: 17
} as const;
const LINK_STYLE = 5;

const MAX_TITLE = 100;

export interface EmbedPerson {
	name: string;
	url: string;
}

export interface EmbedContent {
	title: string;
	url: string;
	/** Below the title, in small letters */
	label: string | null;
	color: string;
	avatar: string | null;
	picture: string;
	badges: string[];
	paint: string | null;
	owner?: EmbedPerson | null;
	channel: EmbedPerson | null;
	createdAt?: string;
	/** Login of the Twitch button */
	twitch: string | null;
}

/** Names can't add formatting, links or mentions */
export const escapeMarkdown = (text: string): string =>
	text.replace(/[\\*_~`|>#[\]()<@:-]/g, '\\$&').replace(/\s+/g, ' ');

/** Discord shows the backslashes of the text of a link */
const BREAKS_LINK = /[\\*`~|[\]<>]|_.*_|:\/\/|@(?:everyone|here)/;

export function link({ name, url }: EmbedPerson): string {
	const text = clip(name, MAX_TITLE).replace(/\s+/g, ' ');
	return BREAKS_LINK.test(text) ? escapeMarkdown(text) : `[${text}](${url})`;
}

export function writeEmbed(content: EmbedContent): string {
	const { title, url, label, avatar, badges, paint, owner, channel, createdAt, twitch } = content;

	const facts = [
		owner && `👤 ${link(owner)}`,
		channel && `💬 ${link(channel)}`,
		// Discord writes the date in the language of each reader
		createdAt && `📅 <t:${Math.floor(Date.parse(createdAt) / 1000)}:D>`
	].filter(Boolean);
	const texts = [
		`## ${link({ name: title, url })}${label ? `\n-# ${escapeMarkdown(label)}` : ''}`,
		[...wornLines(badges, paint, escapeMarkdown), facts.join(' · ')].filter(Boolean).join('\n')
	]
		.filter(Boolean)
		.map((text) => ({ type: Type.text, content: text }));

	const buttons = [
		{ label: SITE_NAME, url },
		...(twitch ? [{ label: 'Twitch', url: `https://www.twitch.tv/${twitch}` }] : [])
	];

	return JSON.stringify({
		component: {
			type: Type.container,
			accent_color: parseInt(content.color.slice(1), 16),
			components: [
				...(avatar
					? [
							{
								type: Type.section,
								components: texts,
								accessory: { type: Type.thumbnail, media: { url: avatar } }
							}
						]
					: texts),
				{
					type: Type.gallery,
					items: [
						{ media: { url: content.picture }, description: clip(title, MAX_TITLE) }
					]
				},
				{
					type: Type.row,
					components: buttons.map((button) => ({
						type: Type.button,
						style: LINK_STYLE,
						...button
					}))
				}
			]
		}
	});
}

/** Seconds, like Discord keeps them */
const MAX_AGE = 1800;

export const embedResponse = (content: EmbedContent): Response =>
	new Response(writeEmbed(content), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': `public, max-age=${MAX_AGE}`,
			'X-Robots-Tag': 'noindex'
		}
	});
