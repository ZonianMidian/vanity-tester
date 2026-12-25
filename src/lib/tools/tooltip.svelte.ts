import type { Attachment } from 'svelte/attachments';

export interface TooltipContent {
	title: string;
	description?: string;
	/** Source of the item, such as the provider name */
	note?: string;
	/** Channel the item belongs to, shown after the note */
	channel?: string;
	/** Marks items the user made, which tints the note */
	custom?: boolean;
	image?: string;
	color?: string;
	count?: number;
}

interface OpenTooltip {
	anchor: HTMLElement;
	content: () => TooltipContent | null | undefined;
}

const HOVER_DELAY = 150;
const PRESS_DELAY = 450;
const PRESS_TOLERANCE = 8;

export const TOOLTIP_ID = 'tooltip';

class TooltipState {
	current = $state.raw<OpenTooltip | null>(null);

	open(next: OpenTooltip): void {
		if (!next.content()) return;
		if (this.current) this.close();
		this.current = next;
		next.anchor.setAttribute('aria-describedby', TOOLTIP_ID);
	}

	close(anchor?: HTMLElement): void {
		if (!this.current || (anchor && this.current.anchor !== anchor)) return;
		this.current.anchor.removeAttribute('aria-describedby');
		this.current = null;
	}
}

export const tooltipState = new TooltipState();

export function tooltip(content: () => TooltipContent | null | undefined): Attachment<HTMLElement> {
	return (node) => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let press: { x: number; y: number } | null = null;
		let pressed = false;

		const open = () => tooltipState.open({ anchor: node, content });

		function close() {
			clearTimeout(timer);
			tooltipState.close(node);
		}

		function handleEnter(event: PointerEvent) {
			if (event.pointerType === 'touch') return;
			clearTimeout(timer);
			timer = setTimeout(open, tooltipState.current ? 0 : HOVER_DELAY);
		}

		function handleLeave(event: PointerEvent) {
			if (event.pointerType !== 'touch') close();
		}

		function handleDown(event: PointerEvent) {
			pressed = false;
			if (event.pointerType !== 'touch') return;

			press = { x: event.clientX, y: event.clientY };
			clearTimeout(timer);
			timer = setTimeout(() => {
				pressed = true;
				open();
			}, PRESS_DELAY);
		}

		function handleMove(event: PointerEvent) {
			if (!press) return;
			const distance = Math.hypot(event.clientX - press.x, event.clientY - press.y);
			if (distance > PRESS_TOLERANCE) handleCancel();
		}

		function handleUp() {
			press = null;
			if (!pressed) clearTimeout(timer);
		}

		function handleCancel() {
			press = null;
			close();
		}

		function handleClick(event: MouseEvent) {
			if (!pressed) return;
			pressed = false;
			event.preventDefault();
			event.stopImmediatePropagation();
		}

		function handleContextMenu(event: MouseEvent) {
			if (press || pressed) event.preventDefault();
		}

		function handleFocus() {
			if (node.matches(':focus-visible')) open();
		}

		const controller = new AbortController();
		const { signal } = controller;

		node.classList.add('has-tooltip');
		node.addEventListener('pointerenter', handleEnter, { signal });
		node.addEventListener('pointerleave', handleLeave, { signal });
		node.addEventListener('pointerdown', handleDown, { signal });
		node.addEventListener('pointermove', handleMove, { signal });
		node.addEventListener('pointerup', handleUp, { signal });
		node.addEventListener('pointercancel', handleCancel, { signal });
		node.addEventListener('click', handleClick, { signal, capture: true });
		node.addEventListener('contextmenu', handleContextMenu, { signal });
		node.addEventListener('focus', handleFocus, { signal });
		node.addEventListener('blur', close, { signal });

		return () => {
			controller.abort();
			close();
		};
	};
}
