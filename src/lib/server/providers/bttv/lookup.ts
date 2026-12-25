import { ProviderError } from '#lib/server/http.ts';

const SOCKET = 'wss://sockets.betterttv.net/ws';
/** An open socket stays silent when the Twitch user has no BetterTTV account */
const TIMEOUT = 2500;

export interface ProUser {
	providerId: string;
	pro: boolean;
	badge?: { url: string } | null;
	usernameEffect?: string | null;
}

export function lookupUser(id: string): Promise<ProUser | null> {
	return new Promise((resolve, reject) => {
		const socket = new WebSocket(SOCKET);
		const channel = `twitch:${id}`;

		function close() {
			clearTimeout(timer);
			socket.onclose = socket.onerror = socket.onmessage = null;
			socket.close();
		}

		function finish(user: ProUser | null) {
			close();
			resolve(user);
		}

		function fail() {
			close();
			reject(new ProviderError('BetterTTV', 503));
		}

		const timer = setTimeout(() => {
			if (socket.readyState === WebSocket.OPEN) finish(null);
			else fail();
		}, TIMEOUT);

		const send = (name: string, data: unknown) => socket.send(JSON.stringify({ name, data }));

		socket.onopen = () => {
			send('join_channel', { name: channel });
			send('broadcast_me', { provider: 'twitch', providerId: id, channel });
		};
		socket.onmessage = ({ data }) => {
			let message: { name?: string; data?: ProUser } | null;
			try {
				message = JSON.parse(data);
			} catch {
				return;
			}
			if (message?.name === 'lookup_user' && message.data?.providerId === id) {
				finish(message.data);
			}
		};
		socket.onerror = socket.onclose = fail;
	});
}
