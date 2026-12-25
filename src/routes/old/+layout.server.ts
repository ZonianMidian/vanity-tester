import type { LayoutServerLoad } from './$types';

import { getCatalog } from '#lib/server/cosmetics.ts';

export const load: LayoutServerLoad = async () => ({ catalog: await getCatalog() });
