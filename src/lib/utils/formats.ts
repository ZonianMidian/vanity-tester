export const formats = ['all', 'animated', 'static'] as const;
export type Format = (typeof formats)[number];

export const parseFormat = (value: string | undefined): Format =>
	formats.find((format) => format === value) ?? 'all';

export const matchesFormat = ({ animated }: { animated?: boolean }, format: Format): boolean =>
	format === 'all' || animated === (format === 'animated');
