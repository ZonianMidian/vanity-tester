/** Runs up to `limit` tasks at once, in the order they arrive */
export function createQueue(limit: number) {
	const waiting: (() => void)[] = [];
	let running = 0;

	return async <T>(task: () => Promise<T>): Promise<T> => {
		if (running >= limit) await new Promise<void>((next) => waiting.push(next));
		else running++;

		try {
			return await task();
		} finally {
			const next = waiting.shift();
			if (next) next();
			else running--;
		}
	};
}
