interface Address {
	searchParams: Pick<URLSearchParams, 'get' | 'entries'>;
}

/** Links use `channel`, and `c` still works to keep them short */
export function readChannel({ searchParams }: Address): string | null {
	return searchParams.get('channel')?.trim() || searchParams.get('c')?.trim() || null;
}

const OWN_PARAMS = ['channel', 'c', 'u'];

/** `from` is the address being replaced, which keeps its other parameters */
export function userPath(login: string, channel?: string | null, from?: Address): string {
	const others = [...(from?.searchParams.entries() ?? [])].filter(
		([name]) => !OWN_PARAMS.includes(name)
	);
	const query = new URLSearchParams([...(channel ? [['channel', channel]] : []), ...others]);

	return `/user/${encodeURIComponent(login)}${query.size ? `?${query}` : ''}`;
}
