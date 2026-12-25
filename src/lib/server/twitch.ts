import type { UserIdentity } from '#lib/types/cosmetics.ts';

import { ProviderError, requestJson } from './http';
import { config } from './config';
import { log } from './logger';

const SOURCE = 'Twitch';

export async function twitchQuery<T>(
	query: string,
	variables: Record<string, unknown>,
	locale = 'en'
): Promise<T> {
	const { data } = await requestJson<{ data?: T | null }>(SOURCE, 'https://gql.twitch.tv/gql', {
		method: 'POST',
		headers: {
			'Client-ID': config.twitch.clientId,
			'Content-Type': 'application/json',
			'Accept-Language': locale.startsWith('en') ? locale : `${locale},en;q=0.9`
		},
		body: JSON.stringify({ query, variables })
	});

	if (!data) throw new ProviderError(SOURCE, 502);
	return data;
}

export type UserQuery = { id: string } | { login: string };

interface TwitchUser {
	id: string;
	login: string;
	displayName: string;
	chatColor: string | null;
}

interface GqlUser extends TwitchUser {
	profileImageURL: string | null;
}

interface IvrUser extends TwitchUser {
	logo: string | null;
}

function toIdentity(user: TwitchUser, avatar: string | null): UserIdentity {
	const { id, login, displayName, chatColor } = user;

	return {
		id,
		login,
		name: displayName.toLowerCase() === login ? displayName : login,
		color: chatColor || null,
		avatar
	};
}

const USER_FIELDS = '{ id login displayName chatColor profileImageURL(width: 300) }';

async function fetchFromTwitch(query: UserQuery): Promise<UserIdentity | null> {
	const { user } = await twitchQuery<{ user: GqlUser | null }>(
		`query User($id: ID, $login: String) {
			user(id: $id, login: $login, lookupType: ALL) ${USER_FIELDS}
		}`,
		query
	);

	return user && toIdentity(user, user.profileImageURL);
}

async function fetchFromIvr(query: UserQuery): Promise<UserIdentity | null> {
	const users = await requestJson<IvrUser[]>(
		'IVR',
		`https://api.ivr.fi/v2/twitch/user?${new URLSearchParams(query)}`
	);

	return users[0] ? toIdentity(users[0], users[0].logo) : null;
}

export async function fetchIdentity(query: UserQuery): Promise<UserIdentity | null> {
	try {
		const user = await fetchFromTwitch(query);
		if (user) return user;
	} catch (err) {
		log.warn(SOURCE, 'Could not look up the user, trying IVR', err);
	}

	return fetchFromIvr(query);
}

export const BATCH_SIZE = 100;

export async function fetchIdentities(logins: string[]): Promise<UserIdentity[]> {
	try {
		const { users } = await twitchQuery<{ users: (GqlUser | null)[] }>(
			`query Users($logins: [String!]) { users(logins: $logins) ${USER_FIELDS} }`,
			{ logins }
		);
		return users.flatMap((user) => (user ? toIdentity(user, user.profileImageURL) : []));
	} catch (err) {
		log.warn(SOURCE, 'Could not look up the users, trying IVR', err);
	}

	const query = new URLSearchParams({ login: logins.join(',') });
	const users = await requestJson<IvrUser[]>('IVR', `https://api.ivr.fi/v2/twitch/user?${query}`);
	return users.map((user) => toIdentity(user, user.logo));
}
