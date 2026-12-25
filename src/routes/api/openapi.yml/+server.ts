import type { RequestHandler } from './$types';

import { publicText } from '#lib/server/response.ts';
import document from '#lib/server/openapi.yml?raw';

const body = document.replaceAll('__VERSION__', __VERSION__);

export const GET: RequestHandler = ({ request }) =>
	publicText(request, body, 'application/yaml; charset=utf-8', 300);
