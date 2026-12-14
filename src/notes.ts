import type Joplin from 'api/Joplin';
import { NoteEntry } from './view';

/** Fields the tree needs; the time and order fields are for sorting. */
export const NOTE_FIELDS = ['id', 'parent_id', 'title', 'is_todo', 'todo_completed', 'user_updated_time', 'user_created_time', 'order', 'deleted_time'];
const PAGE_SIZE = 100;

export interface SortedNote extends NoteEntry {
	parent_id?: string;
	user_updated_time?: number;
	user_created_time?: number;
	order?: number;
	deleted_time?: number;
}

export interface NoteSort {
	/** Joplin's setting notes.sortOrder.field. */
	field: string;
	/** Joplin's setting notes.sortOrder.reverse. */
	reverse: boolean;
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const byTitle = (a: SortedNote, b: SortedNote) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Sorts like Joplin's note list. Custom order puts higher values first, as Joplin does. */
export function sortNotes<T extends SortedNote>(notes: T[], field: string, reverse: boolean): T[] {
	let compare: (a: T, b: T) => number;
	if (field === 'user_updated_time' || field === 'user_created_time') compare = (a, b) => num(a[field]) - num(b[field]) || byTitle(a, b);
	else if (field === 'order') compare = (a, b) => num(b.order) - num(a.order) || num(b.user_created_time) - num(a.user_created_time) || byTitle(a, b);
	else compare = byTitle;
	const sorted = [...notes].sort(compare);
	return reverse && field !== 'order' ? sorted.reverse() : sorted;
}

/** Notes of the given notebooks (not in the trash), sorted. A notebook that fails to load is left out. */
export async function loadNotes(joplin: Pick<Joplin, 'data'>, folderIds: string[], sort: NoteSort): Promise<Map<string, SortedNote[]>> {
	const result = new Map<string, SortedNote[]>();
	for (const id of folderIds) {
		try {
			const all: SortedNote[] = [];
			for (let page = 1; ; page++) {
				const res = await joplin.data.get(['folders', id, 'notes'], { fields: NOTE_FIELDS, page, limit: PAGE_SIZE });
				all.push(...(res?.items ?? []));
				if (!res?.has_more) break;
			}
			result.set(id, sortNotes(all.filter(n => !n.deleted_time), sort.field, sort.reverse));
		} catch (error) {
			console.info(`notebook-multitool: notes of ${id} not loaded`, error);
		}
	}
	return result;
}

async function pages(joplin: Pick<Joplin, 'data'>, path: string[], query: Record<string, unknown>): Promise<any[]> {
	const all: any[] = [];
	for (let page = 1; page <= 50; page++) {
		const res = await joplin.data.get(path, { ...query, page, limit: PAGE_SIZE });
		all.push(...(res?.items ?? []));
		if (!res?.has_more) break;
	}
	return all;
}

/** Notes of the given tags, sorted. A tag that fails to load is left out. */
export async function loadTagNotes(joplin: Pick<Joplin, 'data'>, tagIds: string[], sort: NoteSort): Promise<Map<string, SortedNote[]>> {
	const result = new Map<string, SortedNote[]>();
	for (const id of tagIds) {
		try {
			const notes: SortedNote[] = await pages(joplin, ['tags', id, 'notes'], { fields: NOTE_FIELDS });
			result.set(id, sortNotes(notes.filter(n => n && !n.deleted_time), sort.field, sort.reverse));
		} catch (error) {
			console.info(`notebook-multitool: notes of tag ${id} not loaded`, error);
		}
	}
	return result;
}

/** Most notes a virtual notebook lists. */
export const SEARCH_LIMIT = 100;

/** Runs each search once (Joplin's search syntax); results in Joplin's order. */
export async function runSearches(joplin: Pick<Joplin, 'data'>, searches: { id: string; query: string }[]): Promise<Map<string, SortedNote[]>> {
	const result = new Map<string, SortedNote[]>();
	for (const s of searches) {
		try {
			const res = await joplin.data.get(['search'], { query: s.query, type: 'note', fields: NOTE_FIELDS, limit: SEARCH_LIMIT });
			result.set(s.id, ((res?.items ?? []) as SortedNote[]).filter(n => n && !n.deleted_time));
		} catch (error) {
			console.info(`notebook-multitool: search ${s.id} failed`, error);
			result.set(s.id, []);
		}
	}
	return result;
}

/** Notes a step of "All notes" adds. */
export const ALL_NOTES_STEP = 100;

/**
 * The first `limit` notes of all notebooks in Joplin's sort order ("All notes"
 * in the panel: plugins cannot switch Joplin's own note list to all notes).
 * `more` = there are further notes.
 */
export async function loadAllNotes(joplin: Pick<Joplin, 'data'>, limit: number, sort: NoteSort): Promise<{ notes: SortedNote[]; more: boolean }> {
	const orderBy = ['user_updated_time', 'user_created_time', 'order'].includes(sort.field) ? sort.field : 'title';
	const orderDir = orderBy === 'order' || sort.reverse ? 'DESC' : 'ASC';
	const all: SortedNote[] = [];
	let more = false;
	try {
		for (let page = 1; all.length < limit; page++) {
			const res = await joplin.data.get(['notes'], { fields: NOTE_FIELDS, order_by: orderBy, order_dir: orderDir, page, limit: PAGE_SIZE });
			all.push(...(res?.items ?? []));
			more = !!res?.has_more;
			if (!more) break;
		}
	} catch (error) {
		console.info('notebook-multitool: all notes not loaded', error);
		return { notes: [], more: false };
	}
	if (all.length > limit) more = true;
	return { notes: sortNotes(all.slice(0, limit).filter(n => n && !n.deleted_time), sort.field, sort.reverse), more };
}
