import type { ShareRequest, CosmeticRef } from '#lib/types/cosmetics.ts';

import { DEFAULT_NAME, parseColor, cleanName } from '#lib/cosmetics.ts';
import { RequestError } from '#lib/server/http.ts';
import { readCustom } from '#lib/custom.ts';

const MAX_BADGES = 50;
const MAX_REF_LENGTH = 200;

const invalid = (): RequestError => new RequestError(400, 'error.share_invalid');

function readText(value: unknown, maxLength: number): string {
	if (typeof value !== 'string' || value.length > maxLength) throw invalid();
	return value;
}

const readOptional = (value: unknown, maxLength: number): string | null =>
	value === null || value === undefined || value === '' ? null : readText(value, maxLength);

function readBadges(value: unknown): CosmeticRef[] {
	if (!Array.isArray(value) || value.length > MAX_BADGES) throw invalid();
	return value.map((ref) => readText(ref, MAX_REF_LENGTH));
}

export function parseShareRequest(body: unknown): ShareRequest {
	if (typeof body !== 'object' || body === null) throw invalid();

	const { name, user, channel, color, badges, paint, overrides, custom } = body as Record<
		string,
		unknown
	>;

	const parsedColor = parseColor(readText(color, 7));
	const parsedCustom = readCustom(custom);
	if (!parsedColor || !parsedCustom) throw invalid();

	return {
		name: cleanName(readText(name, 100)) || DEFAULT_NAME,
		user: readOptional(user, 30),
		channel: readOptional(channel, 30),
		color: parsedColor,
		badges: readBadges(badges),
		paint: readOptional(paint, MAX_REF_LENGTH),
		overrides: overrides === true,
		custom: parsedCustom
	};
}
