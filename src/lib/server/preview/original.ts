import { type LookupFunction, BlockList, isIPv6 } from 'node:net';
import { BADGE_SIZE, isPublic } from '#lib/custom.ts';
import { toWebp } from '#lib/server/convert.ts';
import { config } from '#lib/server/config.ts';
import { lookup } from 'node:dns';
import { get } from 'node:https';
import sharp from 'sharp';

const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT = 20_000;

const reserved = new BlockList();
for (const [address, prefix] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.0.2.0', 24],
	['192.88.99.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['198.51.100.0', 24],
	['203.0.113.0', 24],
	['224.0.0.0', 3]
] as const) {
	reserved.addSubnet(address, prefix);
}
// Tunnels that can end in any IPv4 address, and documentation
reserved.addSubnet('2001::', 23, 'ipv6');
reserved.addSubnet('2001:db8::', 32, 'ipv6');
reserved.addSubnet('2002::', 16, 'ipv6');

const global = new BlockList();
global.addSubnet('2000::', 3, 'ipv6');

export const isPublicAddress = (address: string): boolean =>
	isIPv6(address)
		? global.check(address, 'ipv6') && !reserved.check(address, 'ipv6')
		: !reserved.check(address);

/** Checked while connecting, so the domain can't answer with another address afterwards */
const publicLookup: LookupFunction = (hostname, options, callback) =>
	lookup(hostname, { ...options, all: true }, (err, found) => {
		const [first, ...others] = (found ?? []).filter(({ address }) => isPublicAddress(address));
		if (err || !first) callback(err ?? new Error(`${hostname} is not public`), []);
		else if (options.all) callback(null, [first, ...others]);
		else callback(null, first.address, first.family);
	});

/** For addresses that anyone can write. Never follows redirects */
export async function downloadPublic(address: string): Promise<Buffer<ArrayBuffer>> {
	if (!isPublic(address) || new URL(address).port) throw new Error('Not a public address');

	return new Promise((resolve, reject) => {
		const request = get(address, {
			lookup: publicLookup,
			signal: AbortSignal.timeout(TIMEOUT),
			headers: { 'User-Agent': config.http.userAgent, 'Accept-Encoding': 'identity' }
		});
		request.on('error', reject);
		request.on('response', (response) => {
			const chunks: Buffer[] = [];
			let size = 0;

			if (response.statusCode !== 200) {
				request.destroy(new Error(`Answered ${response.statusCode}`));
			}
			response.on('error', reject);
			response.on('data', (chunk: Buffer) => {
				size += chunk.length;
				if (size > MAX_BYTES) request.destroy(new Error('The image is too big'));
				else chunks.push(chunk);
			});
			response.on('end', () => resolve(Buffer.concat(chunks)));
		});
	});
}

/** What wsrv.nl would answer to a blurred image, for the domains that it refuses */
export async function blurOriginal(image: string): Promise<Buffer<ArrayBuffer>> {
	const { searchParams } = new URL(image);
	const [width, height, blur] = ['w', 'h', 'blur'].map((name) => Number(searchParams.get(name)));

	const file = await downloadPublic(searchParams.get('url') ?? '');
	const webp = await toWebp(file, width > BADGE_SIZE ? 'paint' : 'badge');
	const blurred = await sharp(webp, { animated: true })
		.resize(width, height, { fit: 'inside', withoutEnlargement: true })
		.blur(blur)
		.webp()
		.toBuffer();
	return Buffer.from(blurred);
}
