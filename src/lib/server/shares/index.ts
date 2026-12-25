import type {
	CustomCosmetics,
	UserReference,
	ShareRequest,
	SharedLook,
	Badge
} from '#lib/types/cosmetics.ts';

import { toCustomBadge, toCustomPaint, emptyCustom } from '#lib/custom.ts';
import { applyOverride, findOverride, slotKey } from '#lib/cosmetics.ts';
import { getOptionalLook, indexCosmetics } from './resolve';
import { statement } from '#lib/server/database.ts';
import { RequestError } from '#lib/server/http.ts';
import { resolveUser } from '#lib/server/users.ts';
import { createHash } from 'node:crypto';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ID_LENGTH = 7;

interface Snapshot extends Omit<SharedLook, 'id' | 'createdAt' | 'user' | 'channel' | 'custom'> {
	userId: string | null;
	channelId: string | null;
	/** Missing in the links created before there were custom cosmetics */
	custom?: CustomCosmetics;
}

interface ShareRow {
	id: string;
	look: string;
	created_at: number;
}

function hash(content: string): string {
	let rest = BigInt(`0x${createHash('sha256').update(content).digest('hex')}`);
	let text = '';

	while (rest > 0n) {
		text += ALPHABET[Number(rest % 58n)];
		rest /= 58n;
	}

	return text;
}

async function findReference(id: string | null): Promise<UserReference | null> {
	const user = id && (await resolveUser(`id:${id}`).catch(() => null));
	return user ? { id: user.id, login: user.login, name: user.name } : null;
}

async function toSharedLook({ id, look, created_at }: ShareRow): Promise<SharedLook> {
	const {
		userId,
		channelId,
		badges,
		custom = emptyCustom(),
		...snapshot
	} = JSON.parse(look) as Snapshot;
	const [user, channel] = await Promise.all([findReference(userId), findReference(channelId)]);

	return {
		id,
		...snapshot,
		custom,
		user,
		channel,
		badges: badges.map((badge) =>
			badge.channel && channel ? { ...badge, channel: channel.login } : badge
		),
		createdAt: new Date(created_at).toISOString()
	};
}

function findRow(id: string): ShareRow | undefined {
	return statement('SELECT * FROM shares WHERE id = ?').get(id) as unknown as
		ShareRow | undefined;
}

function firstPerSlot(badges: Badge[]): Badge[] {
	const taken = new Set<string>();

	return badges.filter((badge) => {
		const key = slotKey(badge);
		if (taken.has(key)) return false;

		taken.add(key);
		return true;
	});
}

const withoutCount = <T extends { count?: number }>(cosmetic: T): T => ({
	...cosmetic,
	count: undefined
});

async function takeSnapshot(request: ShareRequest): Promise<Snapshot> {
	const look = await getOptionalLook(request.user, request.channel);
	const index = await indexCosmetics(look);
	for (const badge of request.custom.badges.map(toCustomBadge))
		index.badges.set(badge.ref, badge);
	for (const paint of request.custom.paints.map(toCustomPaint))
		index.paints.set(paint.ref, paint);

	const badges = request.badges.flatMap((ref) => index.badges.get(ref) ?? []);
	const paint = request.paint && index.paints.get(request.paint);

	return {
		name: request.name,
		userId: look.user?.user.id ?? null,
		channelId: look.channel?.channel.id ?? null,
		color: request.color,
		badges: firstPerSlot(badges)
			.map((badge) =>
				request.overrides ? applyOverride(badge, findOverride(badge, look.channel)) : badge
			)
			.map(withoutCount),
		paint: paint ? withoutCount(paint) : null,
		overrides: request.overrides && !!look.channel,
		custom: request.custom
	};
}

export async function createShare(request: ShareRequest): Promise<SharedLook> {
	const look = JSON.stringify(await takeSnapshot(request));
	const digest = hash(look);
	const insert = statement(
		'INSERT OR IGNORE INTO shares (id, look, created_at) VALUES (?, ?, ?)'
	);

	for (let length = ID_LENGTH; ; length++) {
		const id = digest.slice(0, length);
		insert.run(id, look, Date.now());

		const row = findRow(id);
		if (row?.look === look) return toSharedLook(row);
	}
}

export async function getShare(id: string): Promise<SharedLook> {
	const row = findRow(id);
	if (!row) throw new RequestError(404, 'error.share_not_found');

	return toSharedLook(row);
}
