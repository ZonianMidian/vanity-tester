import type { CustomCosmetics } from '#lib/types/cosmetics.ts';

import {
	type UploadKind,
	MAX_UPLOAD_MB,
	parseImageUrl,
	deletionLink,
	customImages
} from '#lib/custom.ts';

const STORAGE_KEY = 'uploads';

interface Upload {
	/** Allows deleting the image. It must never leave this browser in a shared link */
	key: string;
	/** Still has to be deleted */
	discarded?: boolean;
}

type Uploads = Record<string, Upload>;

const errors: Record<number, string> = {
	413: 'custom.upload_too_large',
	415: 'custom.upload_unsupported',
	429: 'status.429'
};

/** The message is the key of its translation */
export class UploadError extends Error {}

const uploadError = (res: Response | null) =>
	new UploadError(errors[res?.status ?? 0] ?? 'custom.upload_failed');

/** Used when the storage is blocked */
let memory: Uploads = {};

function readUploads(): Uploads {
	try {
		return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Uploads;
	} catch {
		return memory;
	}
}

function changeUploads(change: (uploads: Uploads) => void): void {
	const uploads = readUploads();
	change(uploads);
	memory = uploads;
	try {
		if (Object.keys(uploads).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(uploads));
		else localStorage.removeItem(STORAGE_KEY);
	} catch {
		// Blocked storage
	}
}

/** Whether this browser uploaded the image, and can delete it */
export const isUploaded = (url: string): boolean => Object.hasOwn(readUploads(), url);

/** Done from the browser, because the host limits the requests of each address */
async function store(image: Blob, host: string): Promise<string> {
	const body = new FormData();
	body.set('file', image, 'image.webp');

	const res = await fetch(`${host}/api/upload`, { method: 'POST', body }).catch(() => null);
	if (!res?.ok) throw uploadError(res);

	const { link, key } = (await res.json()) as { link?: string; key?: string };
	const url = parseImageUrl(link);
	if (!url || !key) throw uploadError(null);

	changeUploads((uploads) => (uploads[url] = { key }));
	return url;
}

/** The images uploaded here that none of the collections use */
export function unusedUploads(urls: string[], ...collections: CustomCosmetics[]): string[] {
	const used = collections.flatMap(customImages);
	return urls.filter((url) => isUploaded(url) && !used.includes(url));
}

/** Deletes what was discarded, including what could not be deleted on earlier visits */
export async function deleteDiscarded(): Promise<void> {
	const discarded = Object.entries(readUploads()).filter(([, upload]) => upload.discarded);

	await Promise.all(
		discarded.map(async ([url, { key }]) => {
			const res = await fetch(deletionLink(url, key), { keepalive: true }).catch(() => null);
			// It answers 400 when the image no longer exists
			if (res?.ok || res?.status === 400) changeUploads((uploads) => delete uploads[url]);
		})
	);
}

export function discardUploads(urls: string[]): void {
	if (!urls.length) return;
	changeUploads((uploads) => {
		for (const url of urls) if (uploads[url]) uploads[url].discarded = true;
	});
	void deleteDiscarded();
}

/** What happens to the images while a dialog is open. Nothing is deleted until it closes */
export class UploadSession {
	/** Changes when the dialog closes, so late uploads are not used by the next one */
	current = $state(0);
	#uploaded: string[] = [];
	#removed: string[] = [];

	/** `null` when the dialog was closed in the meantime */
	async upload(file: File, kind: UploadKind, host: string): Promise<string | null> {
		const session = this.current;
		if (!/^(?:image|video)\//.test(file.type)) throw new UploadError(errors[415]);
		if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new UploadError(errors[413]);

		const converted = await fetch(`/api/convert?kind=${kind}`, {
			method: 'POST',
			headers: { 'Content-Type': file.type },
			body: file
		}).catch(() => null);
		if (!converted?.ok) throw uploadError(converted);

		const image = await converted.blob();
		if (session !== this.current) return null;

		const url = await store(image, host);
		if (session !== this.current) {
			discardUploads([url]);
			return null;
		}
		this.#uploaded.push(url);
		return url;
	}

	remove(url: string): void {
		this.#removed.push(url);
	}

	/** Discarding the changes keeps the images that were already there */
	close(saved: boolean, ...collections: CustomCosmetics[]): void {
		const urls = saved ? [...this.#uploaded, ...this.#removed] : this.#uploaded;
		this.#uploaded = [];
		this.#removed = [];
		this.current++;
		discardUploads(unusedUploads(urls, ...collections));
	}
}
