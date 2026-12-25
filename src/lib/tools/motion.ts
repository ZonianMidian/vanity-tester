import { prefersReducedMotion } from 'svelte/motion';
import { scale, fade, fly } from 'svelte/transition';

const POPOVER_MS = 160;
const EXPAND_MS = 180;
const APPEAR_MS = 140;
const LEAVE_MS = 120;
const POP_MS = 200;
const SLIDE_MS = 220;
const RISE_MS = 320;
const STAGGER_MS = 30;
/** Matches the `stagger` CSS utility: the delay stops growing after six items */
const MAX_STAGGER = 6;

/** Evaluates cubic-bezier(0.22, 1, 0.36, 1) via Newton-Raphson */
export function easeOut(t: number): number {
	if (t <= 0 || t >= 1) return t;
	const x1 = 0.22;
	const y1 = 1;
	const x2 = 0.36;
	const y2 = 1;
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;

	let u = t;
	for (let i = 0; i < 5; i++) {
		const x = ((ax * u + bx) * u + cx) * u - t;
		const dx = (3 * ax * u + 2 * bx) * u + cx;
		if (Math.abs(dx) < 1e-6) break;
		u -= x / dx;
	}
	return ((ay * u + by) * u + cy) * u;
}

export const motionAttribute = (motion: boolean | null): string =>
	motion === null ? '' : `data-motion="${motion ? 'on' : 'off'}"`;

export function setMotion(motion: boolean | null): void {
	if (motion === null) delete document.documentElement.dataset.motion;
	else document.documentElement.dataset.motion = motion ? 'on' : 'off';
}

export function animated(): boolean {
	const motion = document.documentElement.dataset.motion;
	return motion ? motion === 'on' : !prefersReducedMotion.current;
}

export const expand = (node: Element) =>
	animated() ? fly(node, { y: -6, duration: EXPAND_MS, easing: easeOut }) : { duration: 0 };

export const popover = (node: Element) =>
	animated() ? fly(node, { y: -4, duration: POPOVER_MS, easing: easeOut }) : { duration: 0 };

export const appear = (node: Element) =>
	animated() ? fade(node, { duration: APPEAR_MS, easing: easeOut }) : { duration: 0 };

/** Fades and lifts a list item in, staggered by its index */
export const rise = (node: Element, { index = 0 }: { index?: number } = {}) =>
	animated()
		? fly(node, {
				y: 6,
				duration: RISE_MS,
				delay: Math.min(index, MAX_STAGGER) * STAGGER_MS,
				easing: easeOut
			})
		: { duration: 0 };

export const pop = (node: Element) =>
	animated() ? scale(node, { start: 0.6, duration: POP_MS, easing: easeOut }) : { duration: 0 };

export const leave = (node: Element) =>
	animated()
		? scale(node, { start: 0.85, duration: LEAVE_MS, easing: easeOut })
		: { duration: 0 };

/**
 * Slides a `[data-pill]` child under the group's `[aria-pressed='true']` button.
 * Only the transform is animated; the width follows the button without a transition.
 */
export function segmented(group: HTMLElement) {
	const pill = group.querySelector<HTMLElement>('[data-pill]');
	if (!pill) return;

	let placed = false;

	const place = () => {
		const active = group.querySelector<HTMLElement>("[aria-pressed='true']");
		if (!active) {
			pill.hidden = true;
			placed = false;
			return;
		}

		pill.style.transitionDuration = placed && animated() ? `${SLIDE_MS}ms` : '0ms';
		pill.style.width = `${active.offsetWidth}px`;
		pill.style.transform = `translateX(${active.offsetLeft}px)`;
		pill.hidden = false;
		placed = true;
	};

	const resize = new ResizeObserver(place);
	const watch = () => {
		resize.disconnect();
		resize.observe(group);
		for (const button of group.querySelectorAll('button')) resize.observe(button);
	};
	const mutation = new MutationObserver(() => {
		watch();
		place();
	});

	watch();
	mutation.observe(group, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: ['aria-pressed']
	});
	group.dataset.sliding = '';
	place();

	return () => {
		resize.disconnect();
		mutation.disconnect();
		delete group.dataset.sliding;
	};
}
