/**
 * Bitwarden, 1Password, LastPass and Dashlane honor these hints. Other managers
 * look for "username" in labels, placeholders and nearby text.
 */
export const noAutofill = {
	autocomplete: 'off',
	'data-bwignore': 'true',
	'data-1p-ignore': 'true',
	'data-lpignore': 'true',
	'data-form-type': 'other'
} as const;

/** CSS `content` keeps the label out of the DOM scanned by password managers */
export const cssString = (text: string): string => `"${text.replace(/["\\\n]/g, '\\$&')}"`;
