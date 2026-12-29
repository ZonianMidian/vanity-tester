import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { UploadSession, isUploaded } from './uploads.svelte';

const HOST = 'https://images.example';
const LINK = `${HOST}/abc`;
const EMPTY = { badges: [], paints: [] };

let session: UploadSession;
let stored: { link: string; key: string };
const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
	if (url.startsWith('/api/convert')) {
		return new Response('webp', { headers: { 'Content-Type': 'image/webp' } });
	}
	return Response.json(url.endsWith('/upload') ? stored : { success: true });
});

beforeEach(() => {
	const items = new Map<string, string>();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => items.set(key, value),
		removeItem: (key: string) => items.delete(key)
	});
	vi.stubGlobal('fetch', fetch.mockClear());
	stored = { link: LINK, key: 'secret' };
	session = new UploadSession();
});

afterEach(() => vi.unstubAllGlobals());

const upload = () =>
	session.upload(new File(['gif'], 'me.gif', { type: 'image/gif' }), 'badge', HOST);

it('uploads the converted image and deletes it when it is not used', async () => {
	expect(await upload()).toBe(LINK);
	const sent = (fetch.mock.calls[1][1]?.body as FormData).get('file') as File;
	expect([sent.name, sent.type, await sent.text()]).toEqual(['image.webp', 'image/webp', 'webp']);
	expect(isUploaded(LINK)).toBe(true);

	session.close(false, EMPTY);
	await vi.waitFor(() => expect(isUploaded(LINK)).toBe(false));
	expect(fetch.mock.lastCall?.[0]).toBe(`${HOST}/api/delete?key=secret`);
});

it('keeps the images that were saved', async () => {
	await upload();
	session.close(true, { ...EMPTY, badges: [{ id: 'a', title: '', description: '', url: LINK }] });
	expect(isUploaded(LINK)).toBe(true);
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('only accepts links to images', async () => {
	stored.link = 'javascript:alert(1)';
	await expect(upload()).rejects.toThrow('custom.upload_failed');
});
