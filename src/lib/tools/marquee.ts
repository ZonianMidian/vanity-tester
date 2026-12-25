import type { Attachment } from 'svelte/attachments';

import { animated } from './motion';

const PIXELS_PER_SECOND = 40;
const MOVING = 0.7;

/**
 * Scrolls text that doesn't fit while its link or button is hovered or focused.
 * With `data-always` it scrolls for as long as it overflows and animations are on.
 */
export const marquee: Attachment<HTMLElement> = (node) => {
	const host = node.closest<HTMLElement>('button, a, [data-marquee-host]') ?? node;
	const text = node.querySelector<HTMLElement>('.marquee-text');

	function start() {
		if (!text || !animated()) return;

		const overflow = text.scrollWidth - node.clientWidth;
		if (overflow <= 0) return;

		node.style.setProperty('--marquee-distance', `${-overflow}px`);
		node.style.setProperty(
			'--marquee-time',
			`${Math.max(1, overflow / PIXELS_PER_SECOND) / MOVING}s`
		);
		node.classList.add('marquee-moving');
	}

	const stop = () => node.classList.remove('marquee-moving');

	const controller = new AbortController();
	const { signal } = controller;

	if (node.hasAttribute('data-always')) {
		const refresh = () => {
			stop();
			start();
		};
		const resize = new ResizeObserver(refresh);
		const motion = new MutationObserver(refresh);

		resize.observe(node);
		motion.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-motion']
		});
		matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', refresh, {
			signal
		});

		return () => {
			resize.disconnect();
			motion.disconnect();
			controller.abort();
			stop();
		};
	}

	host.addEventListener('pointerenter', start, { signal });
	host.addEventListener('pointerleave', stop, { signal });
	host.addEventListener('pointercancel', stop, { signal });
	host.addEventListener('focus', () => host.matches(':focus-visible') && start(), { signal });
	host.addEventListener('blur', stop, { signal });

	return () => {
		controller.abort();
		stop();
	};
};
