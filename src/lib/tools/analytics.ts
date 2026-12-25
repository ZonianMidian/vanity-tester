export function track(event: string, data: Record<string, unknown> = {}): void {
	if (typeof window !== 'undefined') window.umami?.track(event, data);
}
