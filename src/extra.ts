/**
 * The panel sections below the notebook tree (0.3): tags as a tree and virtual
 * notebooks (saved searches). Rows carry a `key` that is unique within their
 * section, because the same note can show up under several tags.
 */
import { NoteEntry, normalize } from './view';

export interface TagEntry {
	id: string;
	title: string;
}

/** A virtual notebook: a name and a query in Joplin's search syntax. */
export interface SavedSearch {
	id: string;
	name: string;
	query: string;
}

export interface ExtraRow {
	kind: 'tag' | 'search' | 'note';
	/** Unique in the section; also the key of the expanded state. */
	key: string;
	/** Tag id ('' for a group without its own tag), search id or note id. */
	id: string;
	title: string;
	depth: number;
	hasChildren: boolean;
	expanded: boolean;
	selected: boolean;
	match: boolean;
	/** Searches: the query, shown as a tooltip. */
	query?: string;
	/** Notes that are subpages (0.4): the notes above, joined with " › ". */
	path?: string;
	todo?: boolean;
	done?: boolean;
}

export const MAX_SEARCHES = 100;
const MAX_NAME = 100;
const MAX_QUERY = 1000;
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

interface TagNode {
	key: string;
	title: string;
	id: string;
	children: TagNode[];
}

function noteRows(notes: NoteEntry[] | undefined, parentKey: string, depth: number, selectedNoteId: string): ExtraRow[] {
	return (notes ?? []).map(n => ({
		kind: 'note' as const,
		key: `${parentKey}>${n.id}`,
		id: n.id,
		title: n.title,
		depth,
		hasChildren: false,
		expanded: false,
		selected: n.id === selectedNoteId,
		match: false,
		...(n.path ? { path: n.path } : {}),
		todo: !!n.is_todo,
		done: !!n.is_todo && !!n.todo_completed,
	}));
}

/** Tags as a tree: "projekt/alpha" goes below "projekt". */
export function buildTagRows(tags: TagEntry[], expanded: Set<string>, notes: Map<string, NoteEntry[]>, filter: string, selectedNoteId = ''): ExtraRow[] {
	const root: TagNode[] = [];
	const byKey = new Map<string, TagNode>();
	for (const tag of tags) {
		const parts = tag.title.split('/').map(p => p.trim()).filter(Boolean);
		if (!parts.length) continue;
		let level = root;
		let key = 'tag:';
		parts.forEach((part, i) => {
			key += (i ? '/' : '') + part.toLocaleLowerCase();
			let node = byKey.get(key);
			if (!node) {
				node = { key, title: part, id: '', children: [] };
				byKey.set(key, node);
				level.push(node);
			}
			if (i === parts.length - 1) node.id = tag.id;
			level = node.children;
		});
	}

	const query = normalize(filter.trim());
	const matches = (node: TagNode) => normalize(node.key.slice(4)).includes(query);
	const relevant = (node: TagNode): boolean => matches(node) || node.children.some(relevant);

	const rows: ExtraRow[] = [];
	const walk = (nodes: TagNode[], depth: number, filtering: boolean) => {
		for (const node of [...nodes].sort((a, b) => collator.compare(a.title, b.title))) {
			if (filtering && !relevant(node)) continue;
			const isMatch = filtering && matches(node);
			const tagNotes = node.id ? notes.get(node.id) : undefined;
			const hasChildren = node.children.length > 0 || (!!node.id && (!tagNotes || tagNotes.length > 0));
			const open = filtering && !isMatch ? true : expanded.has(node.key) && hasChildren;
			rows.push({ kind: 'tag', key: node.key, id: node.id, title: node.title, depth, hasChildren, expanded: open, selected: false, match: isMatch });
			if (!open) continue;
			walk(node.children, depth + 1, filtering && !isMatch);
			if (!(filtering && !isMatch)) rows.push(...noteRows(tagNotes, node.key, depth + 1, selectedNoteId));
		}
	};
	walk(root, 0, query !== '');
	return rows;
}

/** A valid saved search, or null. */
export function newSearch(name: unknown, query: unknown, id: unknown): SavedSearch | null {
	if (typeof name !== 'string' || typeof query !== 'string' || typeof id !== 'string' || !id) return null;
	const n = name.trim().slice(0, MAX_NAME);
	const q = query.trim().slice(0, MAX_QUERY);
	return n && q ? { id: id.slice(0, 64), name: n, query: q } : null;
}

export function buildSearchRows(searches: SavedSearch[], expanded: Set<string>, notes: Map<string, NoteEntry[]>, filter: string, selectedNoteId = ''): ExtraRow[] {
	const query = normalize(filter.trim());
	const rows: ExtraRow[] = [];
	for (const s of [...searches].sort((a, b) => collator.compare(a.name, b.name))) {
		const isMatch = query !== '' && normalize(s.name).includes(query);
		if (query && !isMatch) continue;
		const key = `search:${s.id}`;
		const found = notes.get(s.id);
		const hasChildren = !found || found.length > 0;
		const open = expanded.has(key) && hasChildren;
		rows.push({ kind: 'search', key, id: s.id, title: s.name, query: s.query, depth: 0, hasChildren, expanded: open, selected: false, match: isMatch });
		if (open) rows.push(...noteRows(found, key, 1, selectedNoteId));
	}
	return rows;
}

/** Rows of "All notes" (top level), narrowed by the filter. */
export function buildAllRows(notes: NoteEntry[], filter: string, selectedNoteId = ''): ExtraRow[] {
	const query = normalize(filter.trim());
	return noteRows(notes.filter(n => !query || normalize(n.title).includes(query)), 'all', 0, selectedNoteId);
}
