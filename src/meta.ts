/**
 * Per-notebook data that syncs with the notebook (Joplin user data).
 * Stored under one key as { v: version, o: order, f: favorite, c: color, i: icon }.
 *
 * Version 1 (0.1/0.2) knows o, f, c. Version 2 (0.3) adds i. Data with an icon is
 * stored as version 2, so a device still on 0.2 treats it as read-only instead of
 * dropping the icon on its next write; data without an icon stays version 1.
 */

export const META_KEY = 'm';
/** Newest format this version reads and writes. */
export const META_VERSION = 2;
const BASE_VERSION = 1;

/** Icons offered in the panel menu. Any single emoji is accepted when read. */
export const ICONS = ['📁', '📂', '⭐', '❤️', '🏠', '💼', '📚', '📝', '💡', '🎯', '🚀', '🔧', '💻', '🎨', '🎵', '📷', '✈️', '🌱', '🍳', '💰', '🏥', '🎓', '🔒', '📦', '🗓️', '✅'];

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** One emoji (with modifiers, joiners or flags), nothing else. */
export function isIcon(value: unknown): value is string {
	if (typeof value !== 'string' || !value || value.length > 16) return false;
	if (!/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value)) return false;
	if (/[\p{L}\p{N}\s<>&"']/u.test(value)) return false;
	return [...segmenter.segment(value)].length === 1;
}

/** Notebook colors. Names are stored; the hex values only colour the panel. */
export const COLORS: Record<string, string> = {
	red: '#e5484d',
	orange: '#f76b15',
	yellow: '#e2b308',
	green: '#30a46c',
	teal: '#12a594',
	blue: '#3e63dd',
	purple: '#8e4ec6',
	pink: '#d6409f',
	grey: '#8b8d98',
};

export interface Meta {
	/** Position among siblings; undefined = sort by title. */
	order?: number;
	favorite?: boolean;
	/** Key of COLORS. */
	color?: string;
	/** One emoji, shown instead of the color dot. */
	icon?: string;
}

export interface ReadMeta {
	meta: Meta;
	/**
	 * False if the stored data comes from another (newer) format. Writing would
	 * destroy fields this version does not know, so the notebook stays read-only.
	 */
	writable: boolean;
}

const EMPTY: ReadMeta = { meta: {}, writable: true };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function readMeta(value: unknown): ReadMeta {
	if (!isObject(value)) return { meta: {}, writable: true };
	const meta: Meta = {};
	if (typeof value.o === 'number' && Number.isFinite(value.o)) meta.order = value.o;
	if (value.f === true) meta.favorite = true;
	if (typeof value.c === 'string' && Object.prototype.hasOwnProperty.call(COLORS, value.c)) meta.color = value.c;
	if (isIcon(value.i)) meta.icon = value.i;
	return { meta, writable: value.v === BASE_VERSION || value.v === META_VERSION };
}

/** The value to store, or null if nothing is set (then the key is deleted). */
export function storedMeta(meta: Meta): Record<string, unknown> | null {
	const out: Record<string, unknown> = { v: isIcon(meta.icon) ? META_VERSION : BASE_VERSION };
	if (typeof meta.order === 'number' && Number.isFinite(meta.order)) out.o = meta.order;
	if (meta.favorite) out.f = true;
	if (meta.color && Object.prototype.hasOwnProperty.call(COLORS, meta.color)) out.c = meta.color;
	if (isIcon(meta.icon)) out.i = meta.icon;
	return Object.keys(out).length > 1 ? out : null;
}

/**
 * Reads our value from a notebook's raw `user_data` field, as Joplin stores it:
 * { "<plugin id>": { "<key>": { v: value, t: time, d?: 1 (deleted) } } }.
 */
export function metaFromUserData(raw: string | undefined, pluginId: string): ReadMeta {
	if (!raw) return EMPTY;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return EMPTY;
	}
	if (!isObject(parsed)) return EMPTY;
	const ours = parsed[pluginId];
	if (!isObject(ours)) return EMPTY;
	const entry = ours[META_KEY];
	if (!isObject(entry) || entry.d) return EMPTY;
	return readMeta(entry.v);
}
