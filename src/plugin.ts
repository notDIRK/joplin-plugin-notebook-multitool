import type Joplin from 'api/Joplin';
import { MenuItemLocation, ModelType, SettingItemType } from 'api/types';
import { COLORS, ICONS, META_KEY, storedMeta } from './meta';
import { Loaded, loadFolders } from './load';
import { messagesFor, Messages } from './messages';
import { Change, invert, PlanError, PlanResult, planMetaChange, planMove } from './moves';
import { ancestorIds, buildView, FolderEntry, signature } from './view';
import { loadNotes, SortedNote } from './notes';
import { DropPosition } from './folderTree';
import { Deps as TimestampDeps, setupTimestamp } from './timestamp/feature';
import { setupTheme } from './theme/feature';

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
		[SHOW_NOTES_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.showNotesLabel,
			description: t.showNotesDescription,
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
	/** A note moved to another notebook (0.3). */
	interface NoteMove { note: string; from: string; to: string }
	type UndoEntry = Change[] | NoteMove;
	const undoStack: UndoEntry[] = [];
	const remember = (entry: UndoEntry) => {
		undoStack.push(entry);
		if (undoStack.length > MAX_UNDO) undoStack.shift();
	};
	let lastSignature = '';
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

	const load = () => loadFolders(joplin);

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

	interface Snapshot { loaded: Loaded; notes: Map<string, SortedNote[]> | undefined; selected: string; selectedNote: string; sig: string }

	/** Everything the panel shows, and a signature that changes when any of it does. */
	const snapshot = async (data?: Loaded): Promise<Snapshot> => {
		const loaded = data ?? (await load());
		const selected = await selectedId();
		const showNotes = (await joplin.settings.value(SHOW_NOTES_SETTING)) !== false;
		let notes: Map<string, SortedNote[]> | undefined;
		let selectedNote = '';
		if (showNotes) {
			const sort = {
				field: String((await joplin.settings.globalValue('notes.sortOrder.field')) ?? 'user_updated_time'),
				reverse: (await joplin.settings.globalValue('notes.sortOrder.reverse')) !== false,
			};
			notes = await loadNotes(joplin, openFolders(loaded.folders), sort);
			selectedNote = await selectedNoteId();
		}
		const noteSig = notes ? JSON.stringify([...notes].map(([id, list]) => [id, list.map(n => [n.id, n.title, n.is_todo, n.todo_completed])])) : '-';
		return { loaded, notes, selected, selectedNote, sig: `${signature(loaded.folders, selected)}\n${selectedNote}\n${noteSig}` };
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
		const view = buildView(loaded.folders, metas, expanded, selected, { notes: current.notes, showNotes: !!current.notes, selectedNoteId: current.selectedNote, filter });
		return { ...view, filter, canUndo: undoStack.length > 0, notice, t: texts, colors: COLORS, icons: ICONS };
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

	const moveNote = async (id: string, parentId: string): Promise<string> => {
		try {
			await joplin.data.put(['notes', id], null, { parent_id: parentId });
			return '';
		} catch (error) {
			return t.noticeError(error instanceof Error ? error.message : String(error));
		}
	};

	const undo = async (): Promise<string> => {
		const last = undoStack[undoStack.length - 1];
		if (!last) return t.undoNothing;
		if (!Array.isArray(last)) {
			const note = await noteParent(last.note);
			if (!note || note.parent_id !== last.to) {
				undoStack.pop();
				return t.undoStale;
			}
			const failed = await moveNote(last.note, last.from);
			if (!failed) undoStack.pop();
			return failed;
		}
		const data = await load();
		if (!last.every(c => sameState(currentState(data, c.id), c.after))) {
			undoStack.pop();
			return t.undoStale;
		}
		const failed = await apply(invert(last));
		if (!failed) undoStack.pop();
		return failed;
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
			const data = await load();
			const target = data.folders.find(f => f.id === String(msg.targetId ?? ''));
			const id = String(msg.noteId ?? '');
			const note = await noteParent(id);
			if (!target || !note) return t.noticeInvalid;
			if (note.parent_id === target.id) return '';
			const from = data.folders.find(f => f.id === note.parent_id);
			if ((from?.share_id || '') !== (target.share_id || '')) return t.noticeShared;
			if (await joplin.settings.value(CONFIRM_SETTING)) {
				if ((await joplin.views.dialogs.showMessageBox(t.confirmMove(note.title, target.title))) !== 0) return '';
			}
			const failed = await moveNote(id, target.id);
			if (failed) return failed;
			remember({ note: id, from: note.parent_id, to: target.id });
			expanded.add(target.id);
			await saveExpanded();
			return '';
		},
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
	};

	// One message at a time, so a drop and a refresh never interleave their writes.
	let queue: Promise<unknown> = Promise.resolve();
	const serial = <T>(fn: () => Promise<T>): Promise<T> => {
		const run = queue.then(fn, fn);
		queue = run.catch(() => undefined);
		return run;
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
					if (!read || (read.writable && !storedMeta(read.meta))) continue;
					await joplin.data.userDataDelete(ModelType.Folder, f.id, META_KEY);
					n++;
				}
				undoStack.length = 0;
				return n;
			});
			await joplin.views.dialogs.showToast({ message: t.removeDataDone(String(count)), duration: 5000 });
			await push();
		},
	});

	await tryMenu(joplin, 'notebookMultitoolToggleMenu', TOGGLE_COMMAND, MenuItemLocation.View);
	await tryMenu(joplin, 'notebookMultitoolRemoveDataMenu', REMOVE_DATA_COMMAND, MenuItemLocation.Tools);
}

async function tryMenu(joplin: PluginApi, id: string, command: string, location: MenuItemLocation) {
	try {
		await joplin.views.menuItems.create(id, command, location);
	} catch (error) {
		console.info(`notebook-multitool: menu item ${id} not created:`, error);
	}
}

