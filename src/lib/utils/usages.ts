/** What the view of owned cosmetics lists */
export const usages = ['owned', 'worn'] as const;
export type Usage = (typeof usages)[number];

export const parseUsage = (value: string | undefined): Usage =>
	usages.find((usage) => usage === value) ?? 'owned';
