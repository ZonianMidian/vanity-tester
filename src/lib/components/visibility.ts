type VisibilityCallback = (visible: boolean) => void;

const callbacks = new WeakMap<Element, VisibilityCallback>();
let observer: IntersectionObserver | null = null;

function getObserver(): IntersectionObserver | null {
	if (typeof IntersectionObserver === 'undefined') return null;

	if (!observer) {
		observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					callbacks.get(entry.target)?.(entry.isIntersecting);
				}
			},
			{ rootMargin: '150px 0px' }
		);
	}

	return observer;
}

export function observeVisibility(node: HTMLElement, onChange: VisibilityCallback): () => void {
	const io = getObserver();
	if (!io) {
		onChange(true);
		return () => {};
	}

	callbacks.set(node, onChange);
	io.observe(node);

	return () => {
		io.unobserve(node);
		callbacks.delete(node);
	};
}
