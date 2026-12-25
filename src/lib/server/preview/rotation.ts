/** Logos that fit side by side on the card of the site */
const MAX_ROW = 11;

/** ms */
const HOLD = 1700;
const FRAME = 50;
const LEAVE = 160;
const ENTER = 320;
const STAGGER = 35;
/** The next logo starts to show before the last one is gone */
const OVERLAP = 60;

const START_SCALE = 0.3;
const END_SCALE = 0.5;
const BOUNCE = 1.9;

interface Pose {
	scale: number;
	opacity: number;
}

export interface PosedLogo extends Pose {
	image: string;
}

export interface Step {
	/** Drawn on top of each other */
	rows: PosedLogo[][];
	/** ms on screen */
	delay: number;
}

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** Rows of similar lengths */
export function splitRows<T>(items: T[]): T[][] {
	const rows = Math.ceil(items.length / MAX_ROW);
	const start = (row: number) => Math.ceil((row * items.length) / rows);
	return Array.from({ length: rows }, (_, row) => items.slice(start(row), start(row + 1)));
}

function leaving(time: number): Pose {
	const progress = clamp(time / LEAVE);
	return { scale: 1 - (1 - END_SCALE) * progress, opacity: 1 - progress };
}

/** Grows a bit too much and settles */
function entering(time: number): Pose {
	const progress = clamp((time - LEAVE + OVERLAP) / ENTER);
	const left = progress - 1;
	const eased = 1 + (BOUNCE + 1) * left ** 3 + BOUNCE * left ** 2;
	return { scale: START_SCALE + (1 - START_SCALE) * eased, opacity: clamp(progress * 2.5) };
}

const poseRow = (logos: string[], pose: (time: number) => Pose, time: number): PosedLogo[] =>
	logos.map((image, position) => ({ image, ...pose(time - position * STAGGER) }));

/** Shows each row for a while, and then its logos pop one by one into the ones of the next row */
export function rotate(rows: string[][]): Step[] {
	return rows.flatMap((logos, i) => {
		const still: Step = { rows: [poseRow(logos, leaving, 0)], delay: HOLD };
		if (rows.length === 1) return still;

		const next = rows[(i + 1) % rows.length];
		const longest = Math.max(logos.length, next.length);
		const duration = (longest - 1) * STAGGER + LEAVE - OVERLAP + ENTER;

		const change = Array.from({ length: Math.ceil(duration / FRAME) - 1 }, (_, frame) => {
			const time = (frame + 1) * FRAME;
			return {
				rows: [poseRow(logos, leaving, time), poseRow(next, entering, time)],
				delay: FRAME
			};
		});

		return [still, ...change];
	});
}
