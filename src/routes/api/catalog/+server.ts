import { requestedLocale, endpoint } from '../endpoint';
import { getCatalog } from '#lib/server/cosmetics.ts';

export const GET = endpoint((event) => getCatalog(requestedLocale(event)), { maxAge: 300 });
