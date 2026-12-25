import type { RequestHandler } from './$types';

import { previewSite } from '#lib/server/preview/index.ts';

const DAY = 24 * 60 * 60;

export const GET: RequestHandler = () => previewSite(DAY);
