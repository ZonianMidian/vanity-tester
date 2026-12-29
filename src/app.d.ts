import type { MotionUpdates } from '#lib/types/cosmetics.ts';
import type { LocaleInfo } from '#lib/types/common.ts';
import type { LinkPreview } from '#lib/seo.ts';

declare global {
	const __VERSION__: string;
	const __COMMIT__: string | null;

	namespace App {
		interface Error {
			message: string;
			status?: number;
			source?: string;
			key?: string;
		}

		interface Locals {
			locale: string;
			theme: 'dark' | 'light' | null;
			origin: string;
		}

		interface PageData {
			catalogMotion?: MotionUpdates;
			lookMotion?: MotionUpdates;
			origin: string;
			/** Site that stores the uploaded images */
			uploader: string;
			linkPreview: LinkPreview | null;
			locale: string;
			/** Language of the `hl` parameter */
			forcedLocale: string | null;
			theme: 'dark' | 'light' | null;
			locales: LocaleInfo[];
		}
	}

	interface Window {
		umami?: { track: (event: string, data?: Record<string, unknown>) => void };
	}
}

export {};
