import type Joplin from 'api/Joplin';
import { NoteEntry } from './view';

/** Fields the tree needs; the time and order fields are for sorting. */
export const NOTE_FIELDS = ['id', 'parent_id', 'title', 'is_todo', 'todo_completed', 'user_updated_time', 'user_created_time', 'order', 'deleted_time'];
const PAGE_SIZE = 100;

export interface SortedNote extends NoteEntry {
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
