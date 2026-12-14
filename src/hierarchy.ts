/**
 * Subpages (0.4): notes below notes. Joplin itself has no such thing, so the
 * hierarchy lives in the user data of the notebook, under its own key:
 * { v: 1, p: { childNoteId: parentNoteId } }.
 *
 * Why on the notebook and not on the note: writing user data changes the object
 * it belongs to. On a note that would change the note itself, and editing it on
 * another device at the same time would make Joplin create a conflict copy.
 *
 * Entries are never trusted: a child or parent that is not (or no longer) in the
 * notebook is ignored when read, and loops are broken, so nothing is ever hidden.
 */

export const HIERARCHY_KEY = 'h';
export const HIERARCHY_VERSION = 1;
/** Longest id we accept (Joplin ids have 32 characters). */
const MAX_ID = 64;

export type Parents = Record<string, string>;

export interface ReadHierarchy {
	parents: Parents;
	/** False for data of a newer format: writing could destroy what we do not know. */
	writable: boolean;
}

const EMPTY: ReadHierarchy = { parents: {}, writable: true };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID;

function cleanParents(value: unknown): Parents {
	const out: Parents = {};
	if (!isObject(value)) return out;
	for (const [child, parent] of Object.entries(value)) {
		if (isId(child) && isId(parent) && child !== parent) out[child] = parent;
	}
	return out;
}

export function readHierarchy(value: unknown): ReadHierarchy {
	if (!isObject(value)) return { parents: {}, writable: true };
	return { parents: cleanParents(value.p), writable: value.v === HIERARCHY_VERSION };
}

/** The value to store, or null if there are no subpages (then the key is deleted). */
export function storedHierarchy(parents: Parents): Record<string, unknown> | null {
	const p = cleanParents(parents);
	return Object.keys(p).length ? { v: HIERARCHY_VERSION, p } : null;
}

/** Reads our value from a notebook's raw `user_data` field (see meta.ts). */
export function hierarchyFromUserData(raw: string | undefined, pluginId: string): ReadHierarchy {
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
	const entry = ours[HIERARCHY_KEY];
	if (!isObject(entry) || entry.d) return EMPTY;
	return readHierarchy(entry.v);
}

/**
 * The parents that count for the given notes (the notes of one notebook that are
 * not in the trash). Unknown children or parents are ignored, loop members go to
 * the top level.
 */
export function effectiveParents(parents: Parents, noteIds: string[]): Map<string, string> {
	const known = new Set(noteIds);
	const valid = new Map<string, string>();
	for (const [child, parent] of Object.entries(parents)) {
		if (known.has(child) && known.has(parent) && child !== parent) valid.set(child, parent);
	}
	const inLoop = (id: string): boolean => {
		const seen = new Set<string>();
		for (let cursor = valid.get(id); cursor; cursor = valid.get(cursor)) {
			if (cursor === id) return true;
			if (seen.has(cursor)) return false;
			seen.add(cursor);
		}
		return false;
	};
	const result = new Map<string, string>();
	for (const [child, parent] of valid) if (!inLoop(child)) result.set(child, parent);
	return result;
}

export interface NoteTreeRow<T> {
	note: T;
	/** 0 = directly in the notebook. */
	level: number;
	/** Parent note, '' on the top level. */
	parentId: string;
	hasChildren: boolean;
}

/** The notes in display order: each note followed by its subpages, all in the order of the note list. */
export function buildNoteTree<T extends { id: string }>(notes: T[], parents: Parents): NoteTreeRow<T>[] {
	const eff = effectiveParents(parents, notes.map(x => x.id));
	const children = new Map<string, T[]>();
	const roots: T[] = [];
	for (const note of notes) {
		const parent = eff.get(note.id);
		if (parent) {
			if (!children.has(parent)) children.set(parent, []);
			(children.get(parent) as T[]).push(note);
		} else roots.push(note);
	}
	const rows: NoteTreeRow<T>[] = [];
	const walk = (list: T[], level: number, parentId: string) => {
		for (const note of list) {
			const below = children.get(note.id) ?? [];
			rows.push({ note, level, parentId, hasChildren: below.length > 0 });
			walk(below, level + 1, note.id);
		}
	};
	walk(roots, 0, '');
	return rows;
}

export type HierarchyPlan = { parents: Parents } | { error: 'invalid' } | null;

/** Makes `childId` a subpage of `parentId` ('' = top level). Refuses loops. */
export function planSubpage(parents: Parents, noteIds: string[], childId: string, parentId: string): HierarchyPlan {
	const known = new Set(noteIds);
	if (!known.has(childId) || (parentId && !known.has(parentId)) || childId === parentId) return { error: 'invalid' };
	const eff = effectiveParents(parents, noteIds);
	if (parentId) {
		for (let cursor: string | undefined = parentId; cursor; cursor = eff.get(cursor)) {
			if (cursor === childId) return { error: 'invalid' };
		}
	}
	if ((parents[childId] ?? '') === parentId) return null;
	const next = { ...parents };
	if (parentId) next[childId] = parentId;
	else delete next[childId];
	return { parents: next };
}

/** Tab: the note becomes a subpage of the note above it on the same level. */
export function planIndent<T extends { id: string }>(parents: Parents, notes: T[], id: string): HierarchyPlan {
	const rows = buildNoteTree(notes, parents);
	const index = rows.findIndex(r => r.note.id === id);
	if (index < 0) return { error: 'invalid' };
	const level = rows[index].level;
	for (let i = index - 1; i >= 0; i--) {
		if (rows[i].level < level) return null;
		if (rows[i].level === level) return planSubpage(parents, notes.map(x => x.id), id, rows[i].note.id);
	}
	return null;
}

/** Shift+Tab: the note moves one level up, below its grandparent. */
export function planOutdent<T extends { id: string }>(parents: Parents, notes: T[], id: string): HierarchyPlan {
	const ids = notes.map(x => x.id);
	if (!ids.includes(id)) return { error: 'invalid' };
	const eff = effectiveParents(parents, ids);
	const parent = eff.get(id);
	if (!parent) return null;
	return planSubpage(parents, ids, id, eff.get(parent) ?? '');
}

/** The note and all its subpages, parents first. */
export function subtree(parents: Parents, noteIds: string[], id: string): string[] {
	const eff = effectiveParents(parents, noteIds);
	const result: string[] = [];
	const visit = (current: string) => {
		result.push(current);
		for (const other of noteIds) if (eff.get(other) === current) visit(other);
	};
	if (noteIds.includes(id)) visit(id);
	return result;
}

export interface TreeMovePlan {
	/** Notes to move, the dragged one first. */
	notes: string[];
	/** New hierarchy of the notebook they leave. */
	source: Parents;
	/** New hierarchy of the notebook they go to. */
	target: Parents;
}

/**
 * Moves a note with its subpages to another notebook. The note lands on the top
 * level there (or below `targetParent`), its subpages keep their places below it.
 */
export function planMoveTree(sourceParents: Parents, sourceIds: string[], targetParents: Parents, id: string, targetParent = ''): TreeMovePlan {
	const notes = subtree(sourceParents, sourceIds, id);
	const moving = new Set(notes);
	const eff = effectiveParents(sourceParents, sourceIds);
	const source: Parents = {};
	for (const [child, parent] of Object.entries(sourceParents)) if (!moving.has(child)) source[child] = parent;
	const target: Parents = { ...targetParents };
	for (const child of notes) {
		const parent = eff.get(child);
		if (child !== id && parent) target[child] = parent;
	}
	if (targetParent) target[id] = targetParent;
	else delete target[id];
	return { notes, source, target };
}

/**
 * Before writing: drops entries whose child or parent is no longer in the notebook.
 * `known` holds the notes of the notebook including those in the trash, so a note
 * that comes back from the trash gets its subpages back.
 */
export function pruneParents(parents: Parents, known: Set<string>): Parents {
	const out: Parents = {};
	for (const [child, parent] of Object.entries(parents)) if (known.has(child) && known.has(parent)) out[child] = parent;
	return out;
}

export interface PathNote {
	title: string;
	parent_id: string;
	deleted_time?: number;
}

/** Longest path shown; deeper chains are cut (and broken data cannot hang the panel). */
const MAX_PATH = 20;

/**
 * Titles of the notes above a note, top first, for lists outside its notebook
 * (tags, virtual notebooks, all notes). Stops at a parent that is not a live note
 * of the same notebook; a loop shows no path.
 */
export function notePath(noteId: string, folderId: string, parents: Parents, lookup: (id: string) => PathNote | undefined): string[] {
	const titles: string[] = [];
	const seen = new Set([noteId]);
	for (let cursor = parents[noteId]; cursor && titles.length < MAX_PATH; cursor = parents[cursor]) {
		if (seen.has(cursor)) return [];
		seen.add(cursor);
		const note = lookup(cursor);
		if (!note || note.parent_id !== folderId || note.deleted_time) break;
		titles.unshift(note.title);
	}
	return titles;
}

/** The first parent on the way up that `lookup` does not know yet (to load it), or none. */
export function missingParents(noteId: string, parents: Parents, lookup: (id: string) => PathNote | undefined): string[] {
	const seen = new Set([noteId]);
	for (let cursor = parents[noteId]; cursor && seen.size <= MAX_PATH; cursor = parents[cursor]) {
		if (seen.has(cursor)) return [];
		seen.add(cursor);
		if (!lookup(cursor)) return [cursor];
	}
	return [];
}
