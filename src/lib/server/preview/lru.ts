/** Keeps the last results until their sizes add up to more than `limit` */
export function createLru<T>(limit: number, sizeOf: (value: T) => number) {
	const entries = new Map<string, { task: Promise<T>; size: number }>();
	let total = 0;

	const forget = (key: string) => {
		total -= entries.get(key)?.size ?? 0;
		entries.delete(key);
	};

	return (
		key: string,
		run: () => Promise<T>,
		/** With a promise, it is kept until that settles */
		keep: (value: T) => boolean | Promise<unknown> = () => true
	): Promise<T> => {
		const known = entries.get(key);
		if (known) {
			entries.delete(key);
			entries.set(key, known);
			return known.task;
		}

		const entry = { task: run(), size: 0 };
		entries.set(key, entry);

		entry.task.then(
			(value) => {
				if (entries.get(key) !== entry) return;
				const kept = keep(value);
				if (!kept) return forget(key);
				if (kept !== true) {
					const drop = () => {
						if (entries.get(key) === entry) forget(key);
					};
					kept.then(drop, drop);
				}

				entry.size = sizeOf(value);
				total += entry.size;
				for (const [oldest, { size }] of entries) {
					if (total <= limit) break;
					if (size) forget(oldest);
				}
			},
			() => {
				if (entries.get(key) === entry) forget(key);
			}
		);

		return entry.task;
	};
}
