import { formatColor, type Format, readColor, type Hsv, toHex, toHsv } from '#lib/utils/color.ts';

const STEP = 0.01;
const BIG_STEP = 0.1;

const clamp = (value: number): number => Math.max(0, Math.min(value, 1));

export class ColorControl {
	format = $state<Format>('hex');

	#picked = $state.raw<Hsv>({ hue: 0, saturation: 0, value: 0 });
	readonly #read: () => string;
	readonly #change: (color: string) => void;

	constructor(read: () => string, change: (color: string) => void) {
		this.#read = read;
		this.#change = change;
	}

	readonly color = $derived.by(() => this.#read().toUpperCase());

	readonly hsv = $derived(toHex(this.#picked) === this.color ? this.#picked : toHsv(this.color));

	readonly pureHue = $derived(toHex({ hue: this.hsv.hue, saturation: 1, value: 1 }));

	readonly text = $derived(formatColor(this.color, this.format));

	readonly percent = $derived({
		saturation: Math.round(this.hsv.saturation * 100),
		brightness: Math.round(this.hsv.value * 100)
	});

	pick(change: Partial<Hsv>): void {
		this.#picked = { ...this.hsv, ...change };
		this.#change(toHex(this.#picked));
	}

	startPicking = (event: PointerEvent): void => {
		const area = event.currentTarget as HTMLElement;

		event.preventDefault();
		area.setPointerCapture(event.pointerId);
		area.querySelector<HTMLElement>('[role="slider"]')?.focus({ preventScroll: true });
		this.#pickAt(area, event);
	};

	keepPicking = (event: PointerEvent): void => {
		const area = event.currentTarget as HTMLElement;
		if (area.hasPointerCapture(event.pointerId)) this.#pickAt(area, event);
	};

	handleKeydown = (event: KeyboardEvent): void => {
		const { saturation, value } = this.hsv;
		const step = event.shiftKey ? BIG_STEP : STEP;
		const moves: Record<string, Partial<Hsv>> = {
			ArrowLeft: { saturation: clamp(saturation - step) },
			ArrowRight: { saturation: clamp(saturation + step) },
			ArrowDown: { value: clamp(value - step) },
			ArrowUp: { value: clamp(value + step) }
		};
		if (!moves[event.key]) return;

		event.preventDefault();
		this.pick(moves[event.key]);
	};

	typeHex({ value }: HTMLInputElement): void {
		if (/^#?[\da-f]{6}$/i.test(value)) this.#change(readColor(value)!);
	}

	write(input: HTMLInputElement, onlyHex = false): void {
		const color = readColor(input.value);
		if (color) this.#change(color);
		input.value = onlyHex ? this.color : this.text;
	}

	#pickAt(area: HTMLElement, { clientX, clientY }: PointerEvent): void {
		const { left, top, width, height } = area.getBoundingClientRect();
		this.pick({
			saturation: clamp((clientX - left) / width),
			value: clamp(1 - (clientY - top) / height)
		});
	}
}
