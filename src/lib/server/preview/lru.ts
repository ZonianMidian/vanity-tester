export function createLru<T>(limit: number) {
	const entries = new Map<string, Promise<T>>();

	const forget = (key: string, task: Promise<T>) => {
		if (entries.get(key) === task) entries.delete(key);
	};

	return (key: string, run: () => Promise<T>, keep: (value: T) => boolean): Promise<T> => {
		const task = entries.get(key) ?? run();

		entries.delete(key);
		entries.set(key, task);
		if (entries.size > limit) entries.delete(entries.keys().next().value as string);

		task.then(
			(value) => {
				if (!keep(value)) forget(key, task);
			},
			() => forget(key, task)
		);

		return task;
	};
}
