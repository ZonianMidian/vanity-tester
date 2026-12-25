import { config } from './config';

const configured = config.server.origin ? new URL(config.server.origin).origin : null;

const isLocal = (hostname: string): boolean =>
	!hostname.includes('.') ||
	/^(?:\d+\.){3}\d+$/.test(hostname) ||
	/\.(?:local|localhost|internal|lan|test)$/.test(hostname);

/**
 * The origin visitors and crawlers use. `url.origin` cannot be trusted for this: behind a proxy that
 * ends TLS the app only sees plain HTTP, and `vite preview` always answers `http`
 */
export function publicOrigin(url: URL, origin: string | null = configured): string {
	if (origin) return origin;
	if (url.protocol === 'https:' || url.port || isLocal(url.hostname)) return url.origin;

	return `https://${url.host}`;
}

/** Known only from the configuration, for work that no request started */
export const configuredOrigin = (): string | null => configured;
