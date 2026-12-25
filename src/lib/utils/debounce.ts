export interface Debounced<A extends unknown[]> {
	(...args: A): void;
	cancel: () => void;
	flush: () => void;
}

export function debounce<A extends unknown[]>(
	func: (...args: A) => void,
	wait: number
): Debounced<A> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending: A | null = null;

	const debounced = (...args: A): void => {
		clearTimeout(timer);
		pending = args;
		timer = setTimeout(debounced.flush, wait);
	};

	debounced.cancel = (): void => {
		clearTimeout(timer);
		timer = undefined;
		pending = null;
	};

	debounced.flush = (): void => {
		if (!pending) return;
		const args = pending;
		debounced.cancel();
		func(...args);
	};

	return debounced;
}
