/** Minimal reader for flat stylesheets: plain rules and `@keyframes`, no nesting or media */

export type Declarations = Map<string, string>;

export interface Rule {
	selectors: string[];
	declarations: Declarations;
}

export interface Keyframe {
	/** 0 to 1 */
	offsets: number[];
	declarations: Declarations;
}

export interface Stylesheet {
	rules: Rule[];
	keyframes: Map<string, Keyframe[]>;
}

/** Splits on `separator` outside parentheses and quotes */
export function splitTopLevel(value: string, separator: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = '';
	let start = 0;
	for (let i = 0; i < value.length; i++) {
		const char = value[i];
		if (quote) {
			if (char === quote) quote = '';
		} else if (char === '"' || char === "'") quote = char;
		else if (char === '(') depth++;
		else if (char === ')') depth--;
		else if (char === separator && depth === 0) {
			parts.push(value.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(value.slice(start));
	return parts.map((part) => part.trim()).filter(Boolean);
}

/** Top-level `prelude { body }` pairs, bodies may hold nested blocks */
function blocks(css: string): { prelude: string; body: string }[] {
	const found: { prelude: string; body: string }[] = [];
	let depth = 0;
	let start = 0;
	let open = 0;
	for (let i = 0; i < css.length; i++) {
		if (css[i] === '{') {
			if (depth++ === 0) open = i;
		} else if (css[i] === '}' && --depth === 0) {
			found.push({ prelude: css.slice(start, open).trim(), body: css.slice(open + 1, i) });
			start = i + 1;
		}
	}
	return found;
}

export function parseDeclarations(body: string): Declarations {
	const declarations: Declarations = new Map();
	for (const part of splitTopLevel(body, ';')) {
		const colon = part.indexOf(':');
		if (colon <= 0) continue;
		const value = part
			.slice(colon + 1)
			.replace(/\s+/g, ' ')
			.replace(/\(\s/g, '(')
			.replace(/\s\)/g, ')')
			.trim();
		declarations.set(part.slice(0, colon).trim().toLowerCase(), value);
	}
	return declarations;
}

function keyframeOffsets(selector: string): number[] {
	return splitTopLevel(selector, ',').flatMap((offset) => {
		if (offset === 'from') return [0];
		if (offset === 'to') return [1];
		const percent = Number(offset.match(/^([\d.]+)%$/)?.[1]);
		return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? [percent / 100] : [];
	});
}

export function parseStylesheet(css: string): Stylesheet {
	const sheet: Stylesheet = { rules: [], keyframes: new Map() };
	for (const { prelude, body } of blocks(css.replace(/\/\*[\s\S]*?\*\//g, ''))) {
		const name = prelude.match(/^@keyframes\s+([\w-]+)$/)?.[1];
		if (name) {
			const frames = blocks(body).map((frame) => ({
				offsets: keyframeOffsets(frame.prelude),
				declarations: parseDeclarations(frame.body)
			}));
			sheet.keyframes.set(name, frames);
		} else if (!prelude.startsWith('@')) {
			sheet.rules.push({
				selectors: splitTopLevel(prelude, ','),
				declarations: parseDeclarations(body)
			});
		}
	}
	return sheet;
}

/** Declarations of the rules that select exactly `.name`, later rules winning */
export function classDeclarations(sheet: Stylesheet, name: string): Declarations {
	const merged: Declarations = new Map();
	for (const rule of sheet.rules) {
		if (!rule.selectors.includes(`.${name}`)) continue;
		for (const [property, value] of rule.declarations) merged.set(property, value);
	}
	return merged;
}

/** Classes used alone as a selector, in order of appearance */
export function simpleClasses(sheet: Stylesheet): string[] {
	const names = sheet.rules.flatMap(({ selectors }) =>
		selectors.flatMap((selector) => selector.match(/^\.([\w-]+)$/)?.[1] ?? [])
	);
	return [...new Set(names)];
}

const MAX_VAR_DEPTH = 8;

/** Replaces `var(--name, fallback)` with the custom properties declared beside it */
export function resolveVars(value: string, declarations: Declarations, depth = 0): string | null {
	if (depth > MAX_VAR_DEPTH) return null;
	let unresolved = false;
	const resolved = value.replace(
		/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g,
		(_, name: string, fallback?: string) => {
			const found = declarations.get(name) ?? fallback?.trim();
			if (found === undefined) {
				unresolved = true;
				return '';
			}
			return resolveVars(found, declarations, depth + 1) ?? ((unresolved = true), '');
		}
	);
	return unresolved ? null : resolved;
}

/** No way out of a declaration or a `<style>` element */
export const isSafeValue = (value: string): boolean => !/[;{}<>\\]|\/\*/.test(value);
