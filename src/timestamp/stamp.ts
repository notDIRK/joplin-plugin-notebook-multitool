import { formatTimestamp, hasDateToken } from './formatTimestamp';

/** What a stamp looks like unless the user configures something else. */
export const DEFAULT_TEMPLATE = '*** {YYYY-MM-DD HH:mm:ss} ***';

export interface StampContext {
	date: Date;
	/** Language for month and weekday names, e.g. "de" or "en". */
	locale: string;
	user: string;
	note: string;
	notebook: string;
	noteId: string;
	/** Id of the notebook the current note is in. */
	notebookId: string;
	/** Notebook path from the top level, e.g. "Work / Projects". */
	path: string;
	/** IANA time zone, e.g. "Europe/Berlin". */
	timeZone: string;
	/** Computer name; empty where it is not available (mobile). */
	host: string;
}

type Named = (ctx: StampContext) => string;

/** Placeholders with a name, written as {name}; names are case-insensitive. */
export const NAMED: Record<string, Named> = {
	user: c => c.user,
	note: c => c.note,
	notebook: c => c.notebook,
	noteid: c => c.noteId,
	notebookid: c => c.notebookId,
	notelink: c => (c.noteId ? `[${c.note.replace(/[[\]]/g, '\\$&')}](:/${c.noteId})` : ''),
	path: c => c.path,
	tz: c => c.timeZone,
	host: c => c.host,
	iso: c => formatTimestamp(c.date, 'YYYY-MM-DD[T]HH:mm:ssZ'),
	unix: c => String(Math.floor(c.date.getTime() / 1000)),
	br: () => '\n',
	b: () => '**',
	'/b': () => '**',
	i: () => '*',
	'/i': () => '*',
};

// {{ and }} are literal braces; {…} is a placeholder (no nested braces).
const PATTERN = /\{\{|\}\}|\{([^{}]*)\}/g;

/**
 * Builds the stamp text from a template. Text outside braces is kept as it is.
 * {name} is a named placeholder (see NAMED); any other {…} containing date
 * tokens is a date format (see formatTimestamp); anything else stays visible.
 * An empty or blank template falls back to DEFAULT_TEMPLATE.
 */
export function renderStamp(template: string, ctx: StampContext): string {
	const effective = template && template.trim() ? template : DEFAULT_TEMPLATE;
	return effective.replace(PATTERN, (match: string, inner?: string) => {
		if (match === '{{') return '{';
		if (match === '}}') return '}';
		const named = NAMED[(inner as string).trim().toLowerCase()];
		if (named) return named(ctx);
		if (hasDateToken(inner as string)) return formatTimestamp(ctx.date, inner as string, ctx.locale);
		return match;
	});
}
