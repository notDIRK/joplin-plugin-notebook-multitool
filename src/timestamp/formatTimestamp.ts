/**
 * Default date format of version 1.0. Tokens follow the moment.js convention
 * that Joplin itself uses for its date/time settings: MM = month, mm = minutes.
 */
export const DEFAULT_FORMAT = 'YYYY-MM-DD-HH-mm-ss';

const pad2 = (n: number) => String(n).padStart(2, '0');

const name = (d: Date, locale: string, options: Intl.DateTimeFormatOptions) =>
	new Intl.DateTimeFormat(locale, options).format(d);

const hour12 = (d: Date) => d.getHours() % 12 || 12;

/** ISO 8601 week number: weeks start on Monday, week 1 contains the first Thursday. */
function isoWeek(d: Date): number {
	const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate());
	thursday.setDate(thursday.getDate() - ((thursday.getDay() + 6) % 7) + 3);
	const jan4 = new Date(thursday.getFullYear(), 0, 4);
	const week1Thursday = new Date(jan4);
	week1Thursday.setDate(jan4.getDate() - ((jan4.getDay() + 6) % 7) + 3);
	return 1 + Math.round((thursday.getTime() - week1Thursday.getTime()) / (7 * 24 * 3600 * 1000));
}

function offset(d: Date, separator: string): string {
	const minutes = -d.getTimezoneOffset();
	const sign = minutes >= 0 ? '+' : '-';
	const abs = Math.abs(minutes);
	return `${sign}${pad2(Math.floor(abs / 60))}${separator}${pad2(abs % 60)}`;
}

type Token = (d: Date, locale: string) => string;

const TOKENS: Record<string, Token> = {
	YYYY: d => String(d.getFullYear()),
	YY: d => pad2(d.getFullYear() % 100),
	MMMM: (d, l) => name(d, l, { month: 'long' }),
	MMM: (d, l) => name(d, l, { month: 'short' }),
	MM: d => pad2(d.getMonth() + 1),
	M: d => String(d.getMonth() + 1),
	DD: d => pad2(d.getDate()),
	D: d => String(d.getDate()),
	dddd: (d, l) => name(d, l, { weekday: 'long' }),
	ddd: (d, l) => name(d, l, { weekday: 'short' }),
	HH: d => pad2(d.getHours()),
	H: d => String(d.getHours()),
	hh: d => pad2(hour12(d)),
	h: d => String(hour12(d)),
	mm: d => pad2(d.getMinutes()),
	m: d => String(d.getMinutes()),
	ss: d => pad2(d.getSeconds()),
	s: d => String(d.getSeconds()),
	A: d => (d.getHours() < 12 ? 'AM' : 'PM'),
	a: d => (d.getHours() < 12 ? 'am' : 'pm'),
	WW: d => pad2(isoWeek(d)),
	W: d => String(isoWeek(d)),
	Q: d => String(Math.floor(d.getMonth() / 3) + 1),
	ZZ: d => offset(d, ''),
	Z: d => offset(d, ':'),
};

// Literal text in [brackets] first, then the longest tokens first.
const PATTERN = new RegExp(
	'\\[([^\\]]*)\\]|' + Object.keys(TOKENS).sort((a, b) => b.length - a.length).join('|'),
	'g',
);

/** True if the text contains at least one date/time token. */
export function hasDateToken(text: string): boolean {
	return [...text.matchAll(PATTERN)].some(m => m[1] === undefined);
}

/**
 * Formats a date in local time. Tokens: see TOKENS (moment.js style);
 * text in [square brackets] is inserted literally; everything else is kept.
 * Month and weekday names use the given locale (e.g. "de", "en").
 * An empty or blank format falls back to DEFAULT_FORMAT.
 */
export function formatTimestamp(date: Date, format: string = DEFAULT_FORMAT, locale = 'en'): string {
	const effective = format && format.trim() ? format : DEFAULT_FORMAT;
	return effective.replace(PATTERN, (match: string, literal?: string) =>
		literal !== undefined ? literal : TOKENS[match](date, locale),
	);
}

/** All date/time tokens, for help texts and their tests. */
export const TOKEN_NAMES = Object.keys(TOKENS);
