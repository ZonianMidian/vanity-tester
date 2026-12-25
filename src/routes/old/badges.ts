import type { Badge } from '#lib/types/cosmetics.ts';

export const isRounded = ({ provider, slot, id, color }: Badge): boolean =>
	!!color ||
	['ffz', 'ffzap'].includes(provider) ||
	slot === 'pro' ||
	/^(vip|moderator)\//.test(id);

const shortNames: Record<string, string> = { bttv: 'BTTV', ffz: 'FFZ', ffzap: 'FFZ:AP' };

export const shortName = ({ id, name }: { id: string; name: string }): string =>
	shortNames[id] ?? name;
