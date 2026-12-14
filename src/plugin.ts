import type Joplin from 'api/Joplin';
import { MenuItemLocation, ModelType, SettingItemType } from 'api/types';
import { COLORS, ICONS, META_KEY, storedMeta } from './meta';
import { Loaded, loadFolders } from './load';
import { messagesFor, Messages } from './messages';
import { Change, invert, PlanError, PlanResult, planMetaChange, planMove } from './moves';
import { ancestorIds, buildView, FolderEntry, signature } from './view';
import { ALL_NOTES_STEP, loadAllNotes, loadNotes, loadTagNotes, NOTE_FIELDS, runSearches, sortNotes, SortedNote } from './notes';
import { buildAllRows, buildSearchRows, buildTagRows, newSearch, SavedSearch, MAX_SEARCHES } from './extra';
import { SearchStore } from './searchStore';
import { combineBody } from './combine';
import { DropPosition } from './folderTree';
import { Deps as TimestampDeps, setupTimestamp } from './timestamp/feature';
import { setupTheme, THEME_SETTING } from './theme/feature';
import { panelVars } from './theme/css';
import { layoutState, panelLayoutKey, sidebarActions } from './sidebar';
import { PLUGIN_ID as OWN_ID } from './load';
import { effectiveParents, subtree, missingParents, notePath, PathNote, HIERARCHY_KEY, HierarchyPlan, Parents, planIndent, planMoveTree, planOutdent, planSubpage, pruneParents, ReadHierarchy, storedHierarchy } from './hierarchy';

export { PLUGIN_ID } from './load';
export const PANEL_ID = 'notebookMultitool.panel';
export const SECTION = 'notebookMultitool';
export const TOGGLE_COMMAND = 'notebookMultitool.togglePanel';
export const UNDO_COMMAND = 'notebookMultitool.undo';
export const REMOVE_DATA_COMMAND = 'notebookMultitool.removeData';
export const CONFIRM_SETTING = 'notebookMultitool.confirmMove';
export const EXPANDED_SETTING = 'notebookMultitool.expanded';
export const TREE_SETTING = 'notebookMultitool.feature.tree';
export const TIMESTAMP_SETTING = 'notebookMultitool.feature.timestamp';
export const SHOW_NOTES_SETTING = 'notebookMultitool.showNotes';
export const SHOW_TAGS_SETTING = 'notebookMultitool.showTags';
export const EXTRA_EXPANDED_SETTING = 'notebookMultitool.expandedExtra';
export const SIDEBAR_SETTING = 'notebookMultitool.replaceSidebar';
export const SIDEBAR_COMMAND = 'notebookMultitool.toggleSidebarMode';
export const SUBPAGES_SETTING = 'notebookMultitool.subpages';
/** Joplin's trash, a virtual notebook with a fixed id (getTrashFolderId). */
export const TRASH_FOLDER_ID = 'de1e7ede1e7ede1e7ede1e7ede1e7ede';
export const SEARCH_DIALOG_ID = 'notebookMultitoolSearchDialog';
export const COMBINE_DIALOG_ID = 'notebookMultitoolCombineDialog';
export const SUBPAGE_DIALOG_ID = 'notebookMultitoolSubpageDialog';

const escapeHtml = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** How often the panel checks for changes made elsewhere (sync, Joplin's sidebar). */
export const POLL_MS = 2000;
const MAX_UNDO = 20;

type PluginApi = Pick<Joplin, 'settings' | 'commands' | 'views' | 'workspace' | 'data' | 'plugins' | 'window' | 'shouldUseDarkColors'>;

export interface Deps {
	/** Runs fn repeatedly; replaced in tests. */
	every?: (fn: () => Promise<void>, ms: number) => void;
	/** From joplin.versionInfo(); the tree needs the desktop app. */
	platform?: 'desktop' | 'mobile';
	timestamp?: TimestampDeps;
	/** Writes the style files; replaced in tests. */
	writeFile?: (path: string, content: string) => Promise<void>;
}

/** Labels for the webview: every text that is not a function. */
const webviewTexts = (t: Messages) =>
	Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v !== 'function'));

export async function setupPlugin(joplin: PluginApi, deps: Deps = {}): Promise<void> {
	const t = messagesFor(await joplin.settings.globalValue('locale'));
	const desktop = (deps.platform ?? 'desktop') === 'desktop';

	await joplin.settings.registerSection(SECTION, {
		label: t.sectionLabel,
		iconName: 'fas fa-sitemap',
		description: t.sectionDescription,
	});
	await joplin.settings.registerSettings({
		// Feature switches (read at start: a change takes effect after a restart).
		[TREE_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: desktop,
			section: SECTION,
			label: t.featureTreeLabel,
			description: t.featureTreeDescription,
		},
		[TIMESTAMP_SETTING]: {
			value: false,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.featureTimestampLabel,
			description: t.featureTimestampDescription,
		},
	});

	// Order = order on the settings page: switches first, then the options.
	if (desktop) await setupTheme(joplin, SECTION, t, { every: deps.every, writeFile: deps.writeFile });
	if (desktop && (await joplin.settings.value(TREE_SETTING)) !== false) await setupTree(joplin, t, deps);
	if (await joplin.settings.value(TIMESTAMP_SETTING)) await setupTimestamp(joplin, SECTION, deps.timestamp);
}

/** The notebook tree panel with synced order, favorites and colors (desktop). */
async function setupTree(joplin: PluginApi, t: Messages, deps: Deps): Promise<void> {
	const every = deps.every ?? ((fn, ms) => { setInterval(() => { void fn(); }, ms); });
	const texts = webviewTexts(t);

	await joplin.settings.registerSettings({
		[CONFIRM_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.confirmMoveLabel,
			description: t.confirmMoveDescription,
		},
		[SIDEBAR_SETTING]: {
			value: false,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.sidebarModeLabel,
			description: t.sidebarModeDescription,
		},
		[SHOW_NOTES_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.showNotesLabel,
			description: t.showNotesDescription,
		},
		[SUBPAGES_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.subpagesLabel,
			description: t.subpagesDescription,
		},
		[SHOW_TAGS_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.showTagsLabel,
			description: t.showTagsDescription,
		},
		// Open sections, tags and virtual notebooks of the panel; per device like the tree.
		[EXTRA_EXPANDED_SETTING]: {
			value: '["section:tags","section:searches"]',
			type: SettingItemType.String,
			public: false,
			section: SECTION,
			label: 'Expanded panel sections',
		},
		// Which notebooks are open in the tree. Per device on purpose: it is a view
		// state, and syncing it would make devices fight over it.
		[EXPANDED_SETTING]: {
			value: '[]',
			type: SettingItemType.String,
			public: false,
			section: SECTION,
			label: 'Expanded notebooks',
		},
	});

	// ---- State -------------------------------------------------------------
	/**
	 * A step on notes: moves to other notebooks (0.3), subpage changes stored at
	 * notebooks and a note created as a subpage (0.4). Undo needs all of it.
	 */
	interface NoteStep {
		kind: 'notes';
		moves: { note: string; from: string; to: string }[];
		hier: { folder: string; before: Parents; after: Parents }[];
		created?: string;
	}
	/** Two notes combined into a new one; `trashed` = originals moved to the trash. */
	interface Combined { kind: 'combine'; note: string; trashed: string[] }
	type UndoEntry = Change[] | NoteStep | Combined;
	const undoStack: UndoEntry[] = [];
	const remember = (entry: UndoEntry) => {
		undoStack.push(entry);
		if (undoStack.length > MAX_UNDO) undoStack.shift();
	};
	let lastSignature = '';
	/** How many notes "All notes" shows; grows by a step with each "more". Per session. */
	let allLimit = ALL_NOTES_STEP;
	let lastSelected = '';
	let expanded = new Set<string>();
	/** Panel filter; per session, not saved. */
	let filter = '';
	try {
		const parsed = JSON.parse(String((await joplin.settings.value(EXPANDED_SETTING)) || '[]'));
		if (Array.isArray(parsed)) expanded = new Set(parsed.filter(x => typeof x === 'string'));
	} catch {
		// A broken value starts with everything collapsed.
	}
	const saveExpanded = () => joplin.settings.setValue(EXPANDED_SETTING, JSON.stringify([...expanded]));
	let extraExpanded = new Set<string>(['section:tags', 'section:searches']);
	try {
		const parsed = JSON.parse(String((await joplin.settings.value(EXTRA_EXPANDED_SETTING)) ?? '["section:tags","section:searches"]'));
		if (Array.isArray(parsed)) extraExpanded = new Set(parsed.filter(x => typeof x === 'string'));
	} catch {
		// Broken value: defaults.
	}
	const saveExtraExpanded = () => joplin.settings.setValue(EXTRA_EXPANDED_SETTING, JSON.stringify([...extraExpanded]));
	// Virtual notebooks live in hidden tags, so they sync (see searchStore.ts).
	const store = new SearchStore(joplin);
	const loadSearches = async () => (await store.loadAll()).searches;
	const loadTags = async () => (await store.loadAll()).tags;

	const load = () => loadFolders(joplin);
	const subpagesOn = async () => (await joplin.settings.value(SUBPAGES_SETTING)) !== false;
	const noteSort = async () => ({
		field: String((await joplin.settings.globalValue('notes.sortOrder.field')) ?? 'user_updated_time'),
		reverse: (await joplin.settings.globalValue('notes.sortOrder.reverse')) !== false,
	});

	const selectedId = async (): Promise<string> => {
		try {
			return (await joplin.workspace.selectedFolder())?.id ?? '';
		} catch {
			return '';
		}
	};

	const selectedNoteId = async (): Promise<string> => {
		try {
			return (await joplin.workspace.selectedNote())?.id ?? '';
		} catch {
			return '';
		}
	};

	/** Expanded notebooks whose parents are all expanded too: their notes are on screen. */
	const openFolders = (folders: FolderEntry[]): string[] =>
		folders.filter(f => expanded.has(f.id) && ancestorIds(folders, f.id).every(id => expanded.has(id))).map(f => f.id);

	interface Extra { tags: { id: string; title: string }[]; tagNotes: Map<string, SortedNote[]>; searches: SavedSearch[]; searchNotes: Map<string, SortedNote[]>; showTags: boolean; allNotes: SortedNote[]; allMore: boolean }
	interface Snapshot { loaded: Loaded; notes: Map<string, SortedNote[]> | undefined; selected: string; selectedNote: string; sig: string; extra: Extra; vars: Record<string, string> | null }

	/** The notDIRK colours for the panel, if the style is on. */
	const styleVars = async (): Promise<Record<string, string> | null> => {
		if (!(await joplin.settings.value(THEME_SETTING))) return null;
		try {
			return panelVars((await joplin.shouldUseDarkColors()) ? 'dark' : 'light');
		} catch {
			return null;
		}
	};

	/** Tags and virtual notebooks; only what is open is loaded. */
	const loadExtra = async (sort: { field: string; reverse: boolean }, showNotes: boolean): Promise<Extra> => {
		const showTags = (await joplin.settings.value(SHOW_TAGS_SETTING)) !== false;
		const all = await store.loadAll();
		const tags = showTags && extraExpanded.has('section:tags') ? all.tags : [];
		const openTagIds = tags.filter(tag => {
			const parts = tag.title.split('/').map(p => p.trim().toLocaleLowerCase()).filter(Boolean);
			return parts.every((_, i) => extraExpanded.has(`tag:${parts.slice(0, i + 1).join('/')}`));
		}).map(tag => tag.id);
		const tagNotes = showNotes ? await loadTagNotes(joplin, openTagIds, sort) : new Map();
		const { searches } = all;
		const openSearches = extraExpanded.has('section:searches') ? searches.filter(x => extraExpanded.has(`search:${x.id}`)) : [];
		const searchNotes = await runSearches(joplin, openSearches);
		// "All notes" loads only while open, and only as far as the user scrolled ("more").
		const allNotes = extraExpanded.has('section:all') ? await loadAllNotes(joplin, allLimit, sort) : { notes: [], more: false };
		return { tags, tagNotes, searches, searchNotes, showTags, allNotes: allNotes.notes, allMore: allNotes.more };
	};

	/**
	 * Subpages (0.4): sets `path` on notes shown outside the tree (tags, virtual
	 * notebooks, all notes). Parent notes not in the lists are loaded, one level per round.
	 */
	const addPaths = async (loaded: Loaded, notes: SortedNote[]) => {
		const known = new Map<string, PathNote>();
		for (const n of notes) known.set(n.id, { title: n.title, parent_id: n.parent_id ?? '', deleted_time: n.deleted_time });
		const parentsOf = (n: SortedNote) => loaded.hierarchies.get(n.parent_id ?? '')?.parents ?? {};
		const withParent = notes.filter(n => parentsOf(n)[n.id]);
		for (let round = 0; round < 20; round++) {
			const missing = new Set(withParent.flatMap(n => missingParents(n.id, parentsOf(n), id => known.get(id))));
			if (!missing.size) break;
			for (const id of missing) {
				try {
					const p = await joplin.data.get(['notes', id], { fields: ['id', 'title', 'parent_id', 'deleted_time'] });
					known.set(id, { title: String(p?.title ?? ''), parent_id: String(p?.parent_id ?? ''), deleted_time: p?.deleted_time });
				} catch {
					// Gone: the path stops there.
					known.set(id, { title: '', parent_id: '', deleted_time: 1 });
				}
			}
		}
		for (const n of withParent) {
			const titles = notePath(n.id, n.parent_id ?? '', parentsOf(n), id => known.get(id));
			if (titles.length) n.path = titles.map(x => x || t.untitled).join(' › ');
		}
	};

	/** Everything the panel shows, and a signature that changes when any of it does. */
	const snapshot = async (data?: Loaded): Promise<Snapshot> => {
		const loaded = data ?? (await load());
		const selected = await selectedId();
		const showNotes = (await joplin.settings.value(SHOW_NOTES_SETTING)) !== false;
		let notes: Map<string, SortedNote[]> | undefined;
		const sort = await noteSort();
		if (showNotes) notes = await loadNotes(joplin, openFolders(loaded.folders), sort);
		const selectedNote = await selectedNoteId();
		const extra = await loadExtra(sort, showNotes);
		if (await subpagesOn()) await addPaths(loaded, [...extra.tagNotes.values(), ...extra.searchNotes.values(), extra.allNotes].flat());
		const noteList = (map: Map<string, SortedNote[]> | undefined) =>
			map ? [...map].map(([id, list]) => [id, list.map(n => [n.id, n.title, n.is_todo, n.todo_completed, n.path ?? ''])]) : '-';
		const extraSig = JSON.stringify([extra.tags, noteList(extra.tagNotes), extra.searches, noteList(extra.searchNotes), [...extraExpanded], noteList(new Map([['all', extra.allNotes]])), extra.allMore]);
		const vars = await styleVars();
		return { loaded, notes, selected, selectedNote, extra, vars, sig: `${signature(loaded.folders, selected)}\n${selectedNote}\n${JSON.stringify(noteList(notes))}\n${extraSig}\n${JSON.stringify(vars)}` };
	};

	const state = async (notice = '', snap?: Snapshot) => {
		let current = snap ?? (await snapshot());
		const { loaded, selected } = current;
		if (selected && selected !== lastSelected) {
			const before = expanded.size;
			for (const id of ancestorIds(loaded.folders, selected)) expanded.add(id);
			if (expanded.size !== before) {
				await saveExpanded();
				current = await snapshot(loaded);
			}
		}
		lastSelected = selected;
		lastSignature = current.sig;
		const metas = new Map([...loaded.metas].map(([id, r]) => [id, r.meta]));
		const subpages = await subpagesOn();
		const noteParents = subpages ? new Map([...loaded.hierarchies].map(([id, h]) => [id, h.parents])) : undefined;
		const view = buildView(loaded.folders, metas, expanded, selected, { notes: current.notes, showNotes: !!current.notes, selectedNoteId: current.selectedNote, filter, noteParents });
		const { extra } = current;
		const sections = { tags: extra.showTags && extraExpanded.has('section:tags'), searches: extraExpanded.has('section:searches'), all: extraExpanded.has('section:all') };
		const allRows = sections.all ? buildAllRows(extra.allNotes, filter, current.selectedNote) : [];
		const tagRows = sections.tags ? buildTagRows(extra.tags, extraExpanded, extra.tagNotes, filter, current.selectedNote) : [];
		const searchRows = sections.searches ? buildSearchRows(extra.searches, extraExpanded, extra.searchNotes, filter, current.selectedNote) : [];
		return { ...view, selectedNoteId: current.selectedNote, panelVars: current.vars, tagRows, searchRows, allRows, allMore: sections.all && extra.allMore, sections, showTags: extra.showTags, filter, canUndo: undoStack.length > 0, subpages, sidebarMode: !!(await joplin.settings.value(SIDEBAR_SETTING)), notice, t: texts, colors: COLORS, icons: ICONS };
	};

	// ---- Writing -------------------------------------------------------------
	const writeState = async (id: string, from: Change['before'], to: Change['after']) => {
		if (from.parent_id !== to.parent_id) await joplin.data.put(['folders', id], null, { parent_id: to.parent_id });
		if (JSON.stringify(storedMeta(from.meta)) !== JSON.stringify(storedMeta(to.meta))) {
			const value = storedMeta(to.meta);
			if (value) await joplin.data.userDataSet(ModelType.Folder, id, META_KEY, value);
			else await joplin.data.userDataDelete(ModelType.Folder, id, META_KEY);
		}
	};

	/** Applies all changes or, if one fails, takes back the ones already written. */
	const apply = async (changes: Change[]): Promise<string> => {
		const done: Change[] = [];
		try {
			for (const c of changes) {
				await writeState(c.id, c.before, c.after);
				done.push(c);
			}
			return '';
		} catch (error) {
			for (const c of invert(done)) {
				try {
					await writeState(c.id, c.before, c.after);
				} catch {
					// Best effort: the user is told that saving failed.
				}
			}
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
	};

	const errorText = (e: PlanError) => ({ invalid: t.noticeInvalid, shared: t.noticeShared, readonly: t.noticeReadonly })[e];

	const commit = async (plan: PlanResult): Promise<string> => {
		if (!plan) return '';
		if ('error' in plan) return errorText(plan.error);
		const failed = await apply(plan.changes);
		if (failed) return failed;
		remember(plan.changes);
		return '';
	};

	const currentState = (data: Loaded, id: string): Change['before'] | null => {
		const f = data.folders.find(x => x.id === id);
		return f ? { parent_id: f.parent_id, meta: data.metas.get(id)?.meta ?? {} } : null;
	};

	const sameState = (a: Change['before'] | null, b: Change['before']) =>
		!!a && a.parent_id === b.parent_id && JSON.stringify(storedMeta(a.meta)) === JSON.stringify(storedMeta(b.meta));

	const noteParent = async (id: string): Promise<{ title: string; parent_id: string } | null> => {
		try {
			const note = await joplin.data.get(['notes', id], { fields: ['id', 'title', 'parent_id'] });
			return note && typeof note.parent_id === 'string' ? { title: String(note.title ?? ''), parent_id: note.parent_id } : null;
		} catch {
			return null;
		}
	};

	const undo = async (): Promise<string> => {
		const last = undoStack[undoStack.length - 1];
		if (!last) return t.undoNothing;
		if (!Array.isArray(last) && last.kind === 'combine') return undoCombine(last);
		if (!Array.isArray(last)) return undoNotes(last);
		const data = await load();
		if (!last.every(c => sameState(currentState(data, c.id), c.after))) {
			undoStack.pop();
			return t.undoStale;
		}
		const failed = await apply(invert(last));
		if (!failed) undoStack.pop();
		return failed;
	};

	// ---- Subpages (0.4) ---------------------------------------------------------
	const sameParents = (a: Parents, b: Parents) => JSON.stringify(storedHierarchy(a)) === JSON.stringify(storedHierarchy(b));

	const writeHier = async (folder: string, from: Parents, to: Parents) => {
		if (sameParents(from, to)) return;
		const value = storedHierarchy(to);
		if (value) await joplin.data.userDataSet(ModelType.Folder, folder, HIERARCHY_KEY, value);
		else await joplin.data.userDataDelete(ModelType.Folder, folder, HIERARCHY_KEY);
	};

	interface HierContext { folder: FolderEntry; read: ReadHierarchy; live: SortedNote[]; known: Set<string> }
	/** A notebook's hierarchy and its notes in the order of the note list; `known` includes the trash. */
	const hierContext = async (data: Loaded, folderId: string): Promise<HierContext | null> => {
		const folder = data.folders.find(f => f.id === folderId);
		if (!folder) return null;
		const all: SortedNote[] = [];
		for (let page = 1; page <= 100; page++) {
			// include_deleted (a string: Joplin compares with "1"): a note in the trash keeps its subpages for when it comes back.
			const res = await joplin.data.get(['folders', folderId, 'notes'], { fields: NOTE_FIELDS, page, limit: 100, include_deleted: '1' });
			all.push(...(res?.items ?? []));
			if (!res?.has_more) break;
		}
		const sort = await noteSort();
		const live = sortNotes(all.filter(n => n && !n.deleted_time), sort.field, sort.reverse);
		return { folder, read: data.hierarchies.get(folderId) ?? { parents: {}, writable: true }, live, known: new Set(all.map(n => n.id)) };
	};

	/** Writes a plan for one notebook; the note `open` (its new parent) is opened in the tree. */
	const commitHier = async (ctx: HierContext, plan: HierarchyPlan, created?: string): Promise<string> => {
		if (!plan) return '';
		if ('error' in plan) return t.noticeInvalid;
		if (!ctx.read.writable) return t.noticeReadonly;
		const after = pruneParents(plan.parents, ctx.known);
		try {
			await writeHier(ctx.folder.id, ctx.read.parents, after);
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		remember({ kind: 'notes', moves: [], hier: [{ folder: ctx.folder.id, before: ctx.read.parents, after }], created });
		return '';
	};

	const expand = async (...ids: string[]) => {
		const before = expanded.size;
		for (const id of ids) if (id) expanded.add(id);
		if (expanded.size !== before) await saveExpanded();
	};

	/** Context of the notebook a note is in, if subpages are on. */
	const noteContext = async (noteId: string): Promise<HierContext | null> => {
		if (!(await subpagesOn())) return null;
		const note = await noteParent(noteId);
		return note ? hierContext(await load(), note.parent_id) : null;
	};

	const indentOrOutdent = async (id: string, plan: (parents: Parents, notes: SortedNote[], id: string) => HierarchyPlan): Promise<string> => {
		const ctx = await noteContext(id);
		if (!ctx) return '';
		const p = plan(ctx.read.parents, ctx.live, id);
		const notice = await commitHier(ctx, p);
		if (!notice && p && 'parents' in p) await expand(p.parents[id]);
		return notice;
	};

	/**
	 * Moves a note with its subpages to another notebook, below `targetParent`
	 * ('' = top level). Notes already moved are moved back if a step fails.
	 */
	const moveTree = async (noteId: string, from: string, to: string, targetParent: string, ask: boolean): Promise<string> => {
		const data = await load();
		const target = data.folders.find(f => f.id === to);
		const note = await noteParent(noteId);
		if (!target || !note || note.parent_id !== from) return t.noticeInvalid;
		const source = data.folders.find(f => f.id === from);
		if ((source?.share_id || '') !== (target.share_id || '')) return t.noticeShared;
		const withSubpages = await subpagesOn();
		const src = withSubpages ? await hierContext(data, from) : null;
		const tgt = withSubpages ? await hierContext(data, to) : null;
		const plan = src && tgt ? planMoveTree(src.read.parents, src.live.map(n => n.id), tgt.read.parents, noteId, targetParent) : { notes: [noteId], source: {}, target: {} };
		if (src && tgt && (!src.read.writable || !tgt.read.writable)) return t.noticeReadonly;
		if (ask && (await joplin.settings.value(CONFIRM_SETTING))) {
			const question = plan.notes.length > 1 ? t.confirmMoveWithSubpages(note.title || t.untitled, target.title, String(plan.notes.length - 1)) : t.confirmMove(note.title || t.untitled, target.title);
			if ((await joplin.views.dialogs.showMessageBox(question)) !== 0) return '';
		}
		const step: NoteStep = { kind: 'notes', moves: [], hier: [] };
		const moving = new Set(plan.notes);
		try {
			for (const id of plan.notes) {
				const current = id === noteId ? note : await noteParent(id);
				if (!current || current.parent_id !== from) continue;
				await joplin.data.put(['notes', id], null, { parent_id: to });
				step.moves.push({ note: id, from, to });
			}
			if (src && tgt) {
				const srcAfter = pruneParents(plan.source, new Set([...src.known].filter(id => !moving.has(id))));
				const tgtAfter = pruneParents(plan.target, new Set([...tgt.known, ...moving]));
				await writeHier(from, src.read.parents, srcAfter);
				step.hier.push({ folder: from, before: src.read.parents, after: srcAfter });
				await writeHier(to, tgt.read.parents, tgtAfter);
				step.hier.push({ folder: to, before: tgt.read.parents, after: tgtAfter });
			}
		} catch (error) {
			await revertNotes(step);
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		remember(step);
		await expand(to, targetParent);
		return '';
	};

	/** Takes a step back, last part first; best effort. */
	const revertNotes = async (step: NoteStep) => {
		for (const h of [...step.hier].reverse()) {
			try { await writeHier(h.folder, h.after, h.before); } catch { /* reported by the caller */ }
		}
		for (const m of [...step.moves].reverse()) {
			try { await joplin.data.put(['notes', m.note], null, { parent_id: m.from }); } catch { /* reported by the caller */ }
		}
	};

	const undoNotes = async (step: NoteStep): Promise<string> => {
		const data = await load();
		let fresh = true;
		for (const m of step.moves) if ((await noteParent(m.note))?.parent_id !== m.to) fresh = false;
		for (const h of step.hier) if (!sameParents(data.hierarchies.get(h.folder)?.parents ?? {}, h.after)) fresh = false;
		if (step.created) {
			let note: any = null;
			try { note = await joplin.data.get(['notes', step.created], { fields: ['id', 'deleted_time'] }); } catch { /* gone */ }
			if (!note || note.deleted_time) fresh = false;
		}
		if (!fresh) {
			undoStack.pop();
			return t.undoStale;
		}
		try {
			for (const h of [...step.hier].reverse()) await writeHier(h.folder, h.after, h.before);
			for (const m of [...step.moves].reverse()) await joplin.data.put(['notes', m.note], null, { parent_id: m.from });
			if (step.created) await joplin.data.delete(['notes', step.created]);
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		undoStack.pop();
		return '';
	};

	/** "Insert as subpage": in the same notebook or, with its subpages, from another one. */
	const makeSubpage = async (childId: string, parentId: string): Promise<string> => {
		if (!(await subpagesOn())) return '';
		const child = await noteParent(childId);
		const parent = await noteParent(parentId);
		if (!child || !parent || childId === parentId) return t.noticeInvalid;
		if (child.parent_id !== parent.parent_id) return moveTree(childId, child.parent_id, parent.parent_id, parentId, true);
		const ctx = await hierContext(await load(), child.parent_id);
		if (!ctx) return t.noticeInvalid;
		const notice = await commitHier(ctx, planSubpage(ctx.read.parents, ctx.live.map(n => n.id), childId, parentId));
		if (!notice) await expand(parentId);
		return notice;
	};

	const newSubpage = async (parentId: string): Promise<string> => {
		const ctx = await noteContext(parentId);
		if (!ctx) return '';
		if (!ctx.read.writable) return t.noticeReadonly;
		let created: { id: string };
		try {
			created = await joplin.data.post(['notes'], null, { parent_id: ctx.folder.id, title: '' });
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		ctx.known.add(created.id);
		const notice = await commitHier(ctx, planSubpage(ctx.read.parents, [...ctx.live.map(n => n.id), created.id], created.id, parentId), created.id);
		await expand(ctx.folder.id, parentId);
		await joplin.commands.execute('openNote', created.id);
		return notice;
	};

	let subpageDialog: string | null = null;
	/** "Make subpage of…": pick the parent among the notes of the same notebook ('' = top level). */
	const subpageOf = async (id: string): Promise<string> => {
		const ctx = await noteContext(id);
		if (!ctx) return '';
		const note = ctx.live.find(n => n.id === id);
		if (!note) return t.noticeInvalid;
		const excluded = new Set(subtree(ctx.read.parents, ctx.live.map(n => n.id), id));
		const current = effectiveParents(ctx.read.parents, ctx.live.map(n => n.id)).get(id) ?? '';
		const choices = ctx.live.filter(n => !excluded.has(n.id));
		if (!subpageDialog) {
			subpageDialog = await joplin.views.dialogs.create(SUBPAGE_DIALOG_ID);
			await joplin.views.dialogs.setFitToContent(subpageDialog, false);
			await joplin.views.dialogs.setButtons(subpageDialog, [{ id: 'ok', title: t.save }, { id: 'cancel', title: t.cancel }]);
		}
		const option = (value: string, label: string) => `<option value="${escapeHtml(value)}"${value === current ? ' selected' : ''}>${escapeHtml(label)}</option>`;
		await joplin.views.dialogs.setHtml(subpageDialog, `
			<form name="subpageOf" style="max-width:560px;font-family:sans-serif">
				<h3 style="margin-top:0">${escapeHtml(t.subpageOfTitle(note.title || t.untitled))}</h3>
				<p><select name="parent" size="12" style="width:100%">${option('', t.topLevelNote)}${choices.map(n => option(n.id, n.title || t.untitled)).join('')}</select></p>
			</form>`);
		const result: any = await joplin.views.dialogs.open(subpageDialog);
		if (result?.id !== 'ok') return '';
		const parent = String(result.formData?.subpageOf?.parent ?? '');
		if (parent && !choices.some(n => n.id === parent)) return t.noticeInvalid;
		const notice = await commitHier(ctx, planSubpage(ctx.read.parents, ctx.live.map(n => n.id), id, parent));
		if (!notice) await expand(parent);
		return notice;
	};

	// ---- Combining notes (0.3) ------------------------------------------------
	const fullNote = async (id: string): Promise<{ id: string; title: string; body: string; parent_id: string; markup_language?: number } | null> => {
		try {
			const n = await joplin.data.get(['notes', id], { fields: ['id', 'title', 'body', 'parent_id', 'markup_language', 'deleted_time'] });
			return n && typeof n.body === 'string' && typeof n.parent_id === 'string' && !n.deleted_time ? { ...n, title: String(n.title ?? '') } : null;
		} catch {
			return null;
		}
	};

	const noteTagIds = async (id: string): Promise<string[]> => {
		const ids: string[] = [];
		for (let page = 1; page <= 50; page++) {
			const res = await joplin.data.get(['notes', id, 'tags'], { fields: ['id'], page, limit: 100 });
			ids.push(...(res?.items ?? []).map((x: any) => x?.id).filter((x: unknown) => typeof x === 'string'));
			if (!res?.has_more) break;
		}
		return ids;
	};

	let combineDialog: string | null = null;
	/** Asks, then writes a new note with both texts; the originals stay unless the user chose the trash. */
	const combine = async (sourceId: string, targetId: string): Promise<string> => {
		if (!sourceId || !targetId || sourceId === targetId) return '';
		const source = await fullNote(sourceId);
		const target = await fullNote(targetId);
		if (!source || !target) return t.noticeInvalid;
		// 2 = HTML: its text would not render inside a Markdown note.
		if (source.markup_language === 2 || target.markup_language === 2) return t.noticeHtmlNote;
		if (!combineDialog) {
			combineDialog = await joplin.views.dialogs.create(COMBINE_DIALOG_ID);
			await joplin.views.dialogs.setFitToContent(combineDialog, false);
			await joplin.views.dialogs.setButtons(combineDialog, [{ id: 'ok', title: t.combineButton }, { id: 'cancel', title: t.cancel }]);
		}
		const targetTitle = target.title || t.untitled;
		await joplin.views.dialogs.setHtml(combineDialog, `
			<form name="combine" style="max-width:560px;font-family:sans-serif">
				<h3 style="margin-top:0">${escapeHtml(t.combineTitle)}</h3>
				<p>${escapeHtml(t.combineIntro(targetTitle, source.title || t.untitled))}</p>
				<p><label>${escapeHtml(t.combineNewTitle)}<br><input name="title" style="width:100%" maxlength="500" value="${escapeHtml(targetTitle)}"></label></p>
				<p><label><input type="checkbox" name="trash"> ${escapeHtml(t.combineTrash)}</label></p>
			</form>`);
		const result: any = await joplin.views.dialogs.open(combineDialog);
		if (result?.id !== 'ok') return '';
		const form = result.formData?.combine ?? {};
		const title = (typeof form.title === 'string' ? form.title.trim().slice(0, 500) : '') || targetTitle;
		let created: { id: string };
		try {
			created = await joplin.data.post(['notes'], null, { parent_id: target.parent_id, title, body: combineBody([target, source], t.untitled) });
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		const entry: Combined = { kind: 'combine', note: created.id, trashed: [] };
		remember(entry);
		let problem = '';
		const fail = (error: unknown) => { problem = problem || t.noticeError(error instanceof Error ? error.message : String(error)); };
		try {
			const tagIds = new Set([...(await noteTagIds(target.id)), ...(await noteTagIds(source.id))]);
			for (const tagId of tagIds) await joplin.data.post(['tags', tagId, 'notes'], null, { id: created.id });
		} catch (error) {
			fail(error);
		}
		if (form.trash) {
			for (const id of [source.id, target.id]) {
				try {
					await joplin.data.delete(['notes', id]);
					entry.trashed.push(id);
				} catch (error) {
					fail(error);
				}
			}
		}
		expanded.add(target.parent_id);
		await saveExpanded();
		await joplin.commands.execute('openNote', created.id);
		return problem;
	};

	/** Combined note to the trash, trashed originals back. */
	const undoCombine = async (entry: Combined): Promise<string> => {
		let note: any = null;
		try {
			note = await joplin.data.get(['notes', entry.note], { fields: ['id', 'deleted_time'] });
		} catch {
			// Gone: stale.
		}
		if (!note || note.deleted_time) {
			undoStack.pop();
			return t.undoStale;
		}
		try {
			await joplin.data.delete(['notes', entry.note]);
			if (entry.trashed.length) await joplin.commands.execute('restoreNote', entry.trashed);
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
		undoStack.pop();
		return '';
	};

	const titleOf = (data: Loaded, id: string) => data.folders.find(f => f.id === id)?.title ?? '';

	// ---- Messages from the webview -------------------------------------------
	const handlers: Record<string, (msg: any) => Promise<string>> = {
		ready: async () => '',
		toggle: async msg => {
			const id = String(msg.id ?? '');
			if (expanded.has(id)) expanded.delete(id);
			else expanded.add(id);
			await saveExpanded();
			return '';
		},
		open: async msg => {
			await joplin.commands.execute('openFolder', String(msg.id ?? ''));
			return '';
		},
		toggleExtra: async msg => {
			const key = String(msg.key ?? '').slice(0, 300);
			if (!key) return '';
			if (extraExpanded.has(key)) extraExpanded.delete(key);
			else extraExpanded.add(key);
			await saveExtraExpanded();
			return '';
		},
		openTag: async msg => {
			await joplin.commands.execute('openTag', String(msg.id ?? ''));
			return '';
		},
		addSearch: async () => editSearch(null, '', ''),
		editSearch: async msg => {
			const found = (await loadSearches()).find(x => x.id === String(msg.id ?? ''));
			return found ? editSearch(found.id, found.name, found.query) : t.noticeInvalid;
		},
		searchFromTag: async msg => {
			const tag = (await loadTags()).find(x => x.id === String(msg.id ?? ''));
			if (!tag) return t.noticeInvalid;
			return editSearch(null, tag.title, `tag:"${tag.title.replace(/"/g, '')}"`);
		},
		deleteSearch: async msg => {
			const list = await loadSearches();
			const found = list.find(x => x.id === String(msg.id ?? ''));
			if (!found) return t.noticeInvalid;
			if ((await joplin.views.dialogs.showMessageBox(t.deleteSearchConfirm(found.name))) !== 0) return '';
			await store.remove(found.id);
			return '';
		},
		filter: async msg => {
			filter = typeof msg.text === 'string' ? msg.text.slice(0, 200) : '';
			return '';
		},
		openNote: async msg => {
			await joplin.commands.execute('openNote', String(msg.id ?? ''));
			return '';
		},
		drop: async msg => {
			const where: DropPosition = ['before', 'after', 'inside'].includes(msg.where) ? msg.where : 'after';
			// Plan on fresh data: a sync may have changed the tree since the panel was drawn.
			const data = await load();
			const plan = planMove(data.folders, data.metas, String(msg.dragId ?? ''), String(msg.targetId ?? ''), where);
			if (plan && 'moved' in plan && plan.moved && (await joplin.settings.value(CONFIRM_SETTING))) {
				const drag = plan.changes.find(c => c.id === msg.dragId) as Change;
				const answer = await joplin.views.dialogs.showMessageBox(t.confirmMove(titleOf(data, drag.id), titleOf(data, drag.after.parent_id)));
				if (answer !== 0) return '';
			}
			const notice = await commit(plan);
			if (!notice && where === 'inside' && plan && 'moved' in plan) {
				expanded.add(String(msg.targetId));
				await saveExpanded();
			}
			return notice;
		},
		moveNote: async msg => {
			const id = String(msg.noteId ?? '');
			const note = await noteParent(id);
			const targetId = String(msg.targetId ?? '');
			if (!note) return t.noticeInvalid;
			if (note.parent_id === targetId) return '';
			return moveTree(id, note.parent_id, targetId, '', true);
		},
		indent: async msg => indentOrOutdent(String(msg.id ?? ''), planIndent),
		outdent: async msg => indentOrOutdent(String(msg.id ?? ''), planOutdent),
		subpage: async msg => makeSubpage(String(msg.childId ?? ''), String(msg.parentId ?? '')),
		newSubpage: async msg => newSubpage(String(msg.id ?? '')),
		subpageOf: async msg => subpageOf(String(msg.id ?? '')),
		combineNotes: async msg => combine(String(msg.sourceId ?? ''), String(msg.targetId ?? '')),
		favorite: async msg => {
			const data = await load();
			const id = String(msg.id ?? '');
			return commit(planMetaChange(data.folders, data.metas, id, { favorite: !data.metas.get(id)?.meta.favorite }));
		},
		color: async msg => {
			const data = await load();
			const color = msg.color === null || msg.color === undefined ? undefined : String(msg.color);
			return commit(planMetaChange(data.folders, data.metas, String(msg.id ?? ''), { color }));
		},
		icon: async msg => {
			const data = await load();
			const icon = msg.icon === null || msg.icon === undefined ? undefined : String(msg.icon);
			return commit(planMetaChange(data.folders, data.metas, String(msg.id ?? ''), { icon }));
		},
		undo: async () => undo(),
		moreAll: async () => {
			allLimit += ALL_NOTES_STEP;
			return '';
		},
		openTrash: async () => {
			await joplin.commands.execute('openFolder', TRASH_FOLDER_ID);
			return '';
		},
		newFolder: async () => {
			await joplin.commands.execute('newFolder');
			return '';
		},
		sync: async () => {
			await joplin.commands.execute('synchronize');
			return '';
		},
	};

	// One message at a time, so a drop and a refresh never interleave their writes.
	let queue: Promise<unknown> = Promise.resolve();
	const serial = <T>(fn: () => Promise<T>): Promise<T> => {
		const run = queue.then(fn, fn);
		queue = run.catch(() => undefined);
		return run;
	};

	// ---- Virtual notebook dialog -----------------------------------------------
	let dialog: string | null = null;
	/** Opens the dialog; id null = a new virtual notebook. Returns a notice. */
	const editSearch = async (id: string | null, name: string, query: string): Promise<string> => {
		if (!dialog) {
			dialog = await joplin.views.dialogs.create(SEARCH_DIALOG_ID);
			// Fit to content measures the form too narrow and cuts it off (Joplin 3.7).
			await joplin.views.dialogs.setFitToContent(dialog, false);
			await joplin.views.dialogs.setButtons(dialog, [{ id: 'ok', title: t.save }, { id: 'cancel', title: t.cancel }]);
		}
		await joplin.views.dialogs.setHtml(dialog, `
			<form name="search" class="nm-search-form" style="max-width:560px;font-family:sans-serif">
				<h3 style="margin-top:0">${escapeHtml(id ? t.editSearch : t.addSearch)}</h3>
				<p><label>${escapeHtml(t.searchName)}<br><input name="name" style="width:100%" maxlength="100" value="${escapeHtml(name)}"></label></p>
				<p><label>${escapeHtml(t.searchQuery)}<br><input name="query" style="width:100%" maxlength="1000" value="${escapeHtml(query)}"></label></p>
				<p style="opacity:.75;font-size:.9em">${escapeHtml(t.searchHelp)}</p>
			</form>`);
		const result: any = await joplin.views.dialogs.open(dialog);
		if (result?.id !== 'ok') return '';
		const form = result.formData?.search ?? {};
		const entry = newSearch(form.name, form.query, id ?? 'new');
		if (!entry) return '';
		if (id) await store.write(id, entry.name, entry.query);
		else {
			if ((await loadSearches()).length >= MAX_SEARCHES) return t.noticeTooMany;
			try {
				await store.create(entry.name, entry.query);
			} catch (error) {
				return t.noticeError(error instanceof Error ? error.message : String(error));
			}
		}
		if (!extraExpanded.has('section:searches')) {
			extraExpanded.add('section:searches');
			await saveExtraExpanded();
		}
		return '';
	};

	const panel = await joplin.views.panels.create(PANEL_ID);
	await joplin.views.panels.setHtml(panel, '<div id="nm-root" class="nm"></div>');
	await joplin.views.panels.addScript(panel, './webview/panel.css');
	await joplin.views.panels.addScript(panel, './webview/panel.js');
	await joplin.views.panels.onMessage(panel, (msg: any) => serial(async () => {
		const handler = handlers[msg?.type];
		if (!handler) return null;
		let notice: string;
		try {
			notice = await handler(msg);
		} catch (error) {
			notice = t.noticeError(error instanceof Error ? error.message : String(error));
		}
		return state(notice);
	}));

	const push = () => serial(async () => {
		const snap = await snapshot();
		if (snap.sig === lastSignature) return;
		joplin.views.panels.postMessage(panel, { type: 'state', state: await state('', snap) });
	});

	every(async () => {
		try {
			if (await joplin.views.panels.visible(panel)) await push();
		} catch (error) {
			console.info('notebook-multitool: refresh failed', error);
		}
	}, POLL_MS);
	await joplin.workspace.onSyncComplete(() => push());
	await joplin.workspace.onNoteSelectionChange(() => push());

	// ---- Commands ------------------------------------------------------------
	await joplin.commands.register({
		name: TOGGLE_COMMAND,
		label: t.togglePanel,
		iconName: 'fas fa-sitemap',
		execute: async () => {
			await joplin.views.panels.show(panel, !(await joplin.views.panels.visible(panel)));
		},
	});

	await joplin.commands.register({
		name: UNDO_COMMAND,
		label: `${t.sectionLabel}: ${t.undo}`,
		execute: async () => {
			const notice = await serial(undo);
			if (notice) await joplin.views.dialogs.showToast({ message: notice, duration: 5000 });
			await push();
		},
	});

	await joplin.commands.register({
		name: REMOVE_DATA_COMMAND,
		label: t.removeData,
		execute: async () => {
			if ((await joplin.views.dialogs.showMessageBox(t.removeDataConfirm)) !== 0) return;
			const count = await serial(async () => {
				const data = await load();
				let n = 0;
				for (const f of data.folders) {
					const read = data.metas.get(f.id);
					if (read && (!read.writable || storedMeta(read.meta))) {
						await joplin.data.userDataDelete(ModelType.Folder, f.id, META_KEY);
						n++;
					}
					const hier = data.hierarchies.get(f.id);
					if (hier && (!hier.writable || storedHierarchy(hier.parents))) {
						await joplin.data.userDataDelete(ModelType.Folder, f.id, HIERARCHY_KEY);
						n++;
					}
				}
				for (const id of (await store.loadAll()).storeIds) {
					await store.remove(id);
					n++;
				}
				undoStack.length = 0;
				return n;
			});
			await joplin.views.dialogs.showToast({ message: t.removeDataDone(String(count)), duration: 5000 });
			await push();
		},
	});

	// ---- Panel instead of Joplin's sidebar ---------------------------------------
	// The mode the layout was last brought to: a change through the command and
	// the onChange event that follows it must not toggle the sidebar twice.
	let appliedMode = !!(await joplin.settings.value(SIDEBAR_SETTING));
	const applySidebarMode = async () => {
		const on = !!(await joplin.settings.value(SIDEBAR_SETTING));
		if (on === appliedMode) return;
		appliedMode = on;
		const layout = layoutState(await joplin.settings.globalValue('ui.layout'), panelLayoutKey(OWN_ID, PANEL_ID));
		const actions = sidebarActions({ ...layout, panelVisible: await joplin.views.panels.visible(panel) }, on);
		if (actions.toggleSideBar) await joplin.commands.execute('toggleSideBar');
		if (actions.showPanel) await joplin.views.panels.show(panel, true);
		if (actions.moveHint && (await joplin.views.dialogs.showMessageBox(t.sidebarMoveHint)) === 0) {
			await joplin.commands.execute('toggleLayoutMoveMode', true);
		}
		// The mode is not part of the tree signature: force a redraw.
		lastSignature = '';
		await push();
	};
	await joplin.settings.onChange(async event => {
		if (event.keys.includes(SIDEBAR_SETTING)) await applySidebarMode();
	});
	await joplin.commands.register({
		name: SIDEBAR_COMMAND,
		label: t.toggleSidebarMode,
		iconName: 'fas fa-columns',
		execute: async () => {
			await joplin.settings.setValue(SIDEBAR_SETTING, !(await joplin.settings.value(SIDEBAR_SETTING)));
			await applySidebarMode();
		},
	});

	await tryMenu(joplin, 'notebookMultitoolToggleMenu', TOGGLE_COMMAND, MenuItemLocation.View);
	await tryMenu(joplin, 'notebookMultitoolSidebarMenu', SIDEBAR_COMMAND, MenuItemLocation.View);
	await tryMenu(joplin, 'notebookMultitoolRemoveDataMenu', REMOVE_DATA_COMMAND, MenuItemLocation.Tools);
}

async function tryMenu(joplin: PluginApi, id: string, command: string, location: MenuItemLocation) {
	try {
		await joplin.views.menuItems.create(id, command, location);
	} catch (error) {
		console.info(`notebook-multitool: menu item ${id} not created:`, error);
	}
}

