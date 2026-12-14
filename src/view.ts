import { buildFolderTree, FolderNode } from './folderTree';
import { Meta } from './meta';
import { buildNoteTree, Parents } from './hierarchy';

/** A notebook as the data API returns it. */
export interface FolderEntry {
	id: string;
	parent_id: string;
	title: string;
	updated_time?: number;
	deleted_time?: number;
	share_id?: string;
	user_data?: string;
}

/** A note as the data API returns it (only the fields the tree needs). */
export interface NoteEntry {
	id: string;
	title: string;
	is_todo?: number;
	todo_completed?: number;
	/** Subpages (0.4), lists outside the tree: titles of the notes above, joined with " › ". */
	path?: string;
}

/** One visible line of the panel tree: a notebook or (0.3) a note. */
export interface ViewRow {
	kind: 'folder' | 'note';
	id: string;
	/** Notes only: the notebook the note is in. */
	parentId?: string;
	/** Subpages only (0.4): the note it is below. */
	parentNoteId?: string;
	/** Notes only: to-do and done. */
	todo?: boolean;
	done?: boolean;
	title: string;
	depth: number;
	hasChildren: boolean;
	expanded: boolean;
	/** Color shown: own or inherited from the nearest parent with one. */
	color?: string;
	ownColor?: string;
	/** Own icon (not inherited). */
	icon?: string;
	favorite: boolean;
	selected: boolean;
	/** Filter: the title matches. */
	match?: boolean;
}

export interface Favorite {
	id: string;
	title: string;
	/** Titles of the parents, top first, joined with " / ". */
	path: string;
	color?: string;
	icon?: string;
}

export interface View {
	rows: ViewRow[];
	favorites: Favorite[];
}

export function liveFolders(folders: FolderEntry[]): FolderEntry[] {
	return folders.filter(f => !f.deleted_time);
}

export interface ViewOptions {
	/** Notes of the notebooks whose notes are loaded, already sorted. */
	notes?: Map<string, NoteEntry[]>;
	/** Notes are shown in the tree; defaults to true when notes are given. */
	showNotes?: boolean;
	selectedNoteId?: string;
	/** Text typed into the panel filter; empty = the normal tree. */
	filter?: string;
	/** Subpages (0.4): per notebook, child note id -> parent note id. */
	noteParents?: Map<string, Parents>;
}

/** Lower case without accents, for the filter. */
export const normalize = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

export function buildView(folders: FolderEntry[], metas: Map<string, Meta>, expanded: Set<string>, selectedId: string, options: ViewOptions = {}): View {
	const notes = options.notes ?? new Map<string, NoteEntry[]>();
	const showNotes = options.showNotes ?? !!options.notes;
	/** True if the notebook has notes, or may have (not loaded yet). */
	const mayHaveNotes = (id: string) => showNotes && (!notes.has(id) || (notes.get(id) as NoteEntry[]).length > 0);
	const tree = buildFolderTree(folders.map(f => ({ id: f.id, parent_id: f.parent_id, title: f.title, order: metas.get(f.id)?.order })));
	const rows: ViewRow[] = [];
	const favorites: Favorite[] = [];

	// Filter: a notebook is relevant if its title matches, one of its loaded notes
	// matches, or something below it is relevant.
	const query = normalize((options.filter ?? '').trim());
	const matches = (title: string) => normalize(title).includes(query);
	const relevantCache = new Map<string, boolean>();
	const relevant = (node: FolderNode): boolean => {
		let r = relevantCache.get(node.id);
		if (r === undefined) {
			r = matches(node.title) || (notes.get(node.id) ?? []).some(n => matches(n.title)) || node.children.some(relevant);
			relevantCache.set(node.id, r);
		}
		return r;
	};

	/** filtering: true while inside the parents of matches (not inside a matching notebook). */
	const walk = (nodes: FolderNode[], depth: number, inherited: string | undefined, path: string[], visible: boolean, filtering: boolean) => {
		for (const node of nodes) {
			const meta = metas.get(node.id) ?? {};
			const color = meta.color ?? inherited;
			const shown = visible && (!filtering || relevant(node));
			const isMatch = filtering && matches(node.title);
			// Parents of matches open by themselves; a match keeps its own state.
			const isOpen = filtering && !isMatch ? true : expanded.has(node.id);
			const hasChildren = node.children.length > 0 || mayHaveNotes(node.id);
			const filterBelow = filtering && !isMatch;
			if (shown) {
				rows.push({
					kind: 'folder',
					id: node.id,
					title: node.title,
					depth,
					hasChildren,
					expanded: isOpen && hasChildren,
					color,
					ownColor: meta.color,
					icon: meta.icon,
					favorite: !!meta.favorite,
					selected: node.id === selectedId,
					match: isMatch,
				});
			}
			if (meta.favorite) favorites.push({ id: node.id, title: node.title, path: path.join(' / '), color, icon: meta.icon });
			walk(node.children, depth + 1, color, [...path, node.title], shown && isOpen, filterBelow);
			if (shown && isOpen && showNotes) noteRows(node.id, depth + 1, color, filterBelow);
		}
	};

	/** The notes of an open notebook, subpages below their notes (0.4). */
	const noteRows = (folderId: string, depth: number, color: string | undefined, filtering: boolean) => {
		const tree = buildNoteTree(notes.get(folderId) ?? [], options.noteParents?.get(folderId) ?? {});
		// Bottom up: a note is relevant to the filter if it or a subpage below it matches.
		const relevantNote = new Set<string>();
		for (let i = tree.length - 1; i >= 0; i--) {
			const r = tree[i];
			if (relevantNote.has(r.note.id) || matches(r.note.title)) {
				relevantNote.add(r.note.id);
				if (r.parentId) relevantNote.add(r.parentId);
			}
		}
		// The parents of the open note are open, so it can be seen.
		const parentOf = new Map(tree.map(r => [r.note.id, r.parentId]));
		const selectedPath = new Set<string>();
		for (let cursor = parentOf.get(options.selectedNoteId ?? '') ?? ''; cursor && !selectedPath.has(cursor); cursor = parentOf.get(cursor) ?? '') selectedPath.add(cursor);
		/** Per note: its subpages are on screen / still filtered. */
		const showsBelow = new Map<string, boolean>();
		const filtersBelow = new Map<string, boolean>();
		for (const r of tree) {
			const note = r.note;
			const above = r.parentId ? (showsBelow.get(r.parentId) as boolean) : true;
			const filteringHere = r.parentId ? (filtersBelow.get(r.parentId) as boolean) : filtering;
			const shown = above && (!filteringHere || relevantNote.has(note.id));
			const isMatch = filteringHere && matches(note.title);
			const isOpen = r.hasChildren && ((filteringHere && !isMatch) || expanded.has(note.id) || selectedPath.has(note.id));
			showsBelow.set(note.id, shown && isOpen);
			filtersBelow.set(note.id, filteringHere && !isMatch);
			if (!shown) continue;
			rows.push({
				kind: 'note',
				id: note.id,
				parentId: folderId,
				...(r.parentId ? { parentNoteId: r.parentId } : {}),
				title: note.title,
				depth: depth + r.level,
				hasChildren: r.hasChildren,
				expanded: isOpen,
				color,
				favorite: false,
				selected: note.id === options.selectedNoteId,
				todo: !!note.is_todo,
				done: !!note.is_todo && !!note.todo_completed,
				...(filtering ? { match: isMatch } : {}),
			});
		}
	};
	walk(tree, 0, undefined, [], true, query !== '');
	return { rows, favorites };
}

/** Parents of a notebook, nearest first. Stops at a missing parent or a loop. */
export function ancestorIds(folders: FolderEntry[], id: string): string[] {
	const byId = new Map(folders.map(f => [f.id, f]));
	const result: string[] = [];
	const seen = new Set([id]);
	for (let cursor = byId.get(id)?.parent_id ?? ''; cursor && byId.has(cursor) && !seen.has(cursor); cursor = byId.get(cursor)?.parent_id ?? '') {
		result.push(cursor);
		seen.add(cursor);
	}
	return result;
}

/** Changes whenever something the panel shows may have changed. */
export function signature(folders: FolderEntry[], selectedId: string): string {
	const parts = folders
		.map(f => JSON.stringify([f.id, f.parent_id, f.title, f.updated_time ?? 0, f.deleted_time ?? 0, f.share_id ?? '', f.user_data ?? '']))
		.sort();
	return `${selectedId}\n${parts.join('\n')}`;
}
