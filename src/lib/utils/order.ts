interface Ordered {
	name: string;
	order?: number;
}

export const byOrder = (a: Ordered, b: Ordered): number =>
	(a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name, 'en');
