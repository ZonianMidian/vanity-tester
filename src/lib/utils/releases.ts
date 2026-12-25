export const releases = ['all', 'published', 'unpublished'] as const;
export type Release = (typeof releases)[number];

export const parseRelease = (value: string | undefined): Release =>
	releases.find((release) => release === value) ?? 'all';

export const matchesRelease = (
	{ unpublished = false }: { unpublished?: boolean },
	release: Release
): boolean => release === 'all' || unpublished === (release === 'unpublished');
