import type Joplin from 'api/Joplin';
import { MenuItemLocation, ModelType, SettingItemType } from 'api/types';
import { COLORS, META_KEY, ReadMeta, metaFromUserData, readMeta, storedMeta } from './meta';
import { messagesFor, Messages } from './messages';
import { Change, invert, PlanError, PlanResult, planMetaChange, planMove } from './moves';
import { ancestorIds, buildView, FolderEntry, liveFolders, signature } from './view';
import { DropPosition } from './folderTree';
import { Deps as TimestampDeps, setupTimestamp } from './timestamp/feature';

export const PLUGIN_ID = 'io.github.notdirk.notebook-multitool';
export const PANEL_ID = 'notebookMultitool.panel';
export const SECTION = 'notebookMultitool';
export const TOGGLE_COMMAND = 'notebookMultitool.togglePanel';
export const UNDO_COMMAND = 'notebookMultitool.undo';
export const REMOVE_DATA_COMMAND = 'notebookMultitool.removeData';
export const CONFIRM_SETTING = 'notebookMultitool.confirmMove';
export const EXPANDED_SETTING = 'notebookMultitool.expanded';
export const TREE_SETTING = 'notebookMultitool.feature.tree';
export const TIMESTAMP_SETTING = 'notebookMultitool.feature.timestamp';

/** How often the panel checks for changes made elsewhere (sync, Joplin's sidebar). */
export const POLL_MS = 2000;
const PAGE_SIZE = 100;
const MAX_UNDO = 20;
const FIELDS = ['id', 'parent_id', 'title', 'updated_time', 'deleted_time', 'share_id', 'user_data'];

type PluginApi = Pick<Joplin, 'settings' | 'commands' | 'views' | 'workspace' | 'data'>;

export interface Deps {
	/** Runs fn repeatedly; replaced in tests. */
	every?: (fn: () => Promise<void>, ms: number) => void;
	/** From joplin.versionInfo(); the tree needs the desktop app. */
	platform?: 'desktop' | 'mobile';
	timestamp?: TimestampDeps;
}

interface Loaded {
	folders: FolderEntry[];
	metas: Map<string, ReadMeta>;
}

/** Labels for the webview: every text that is not a function. */
const webviewTexts = (t: Messages) =>
	Object.fromEntries(Object.entries(t).filter(([, v]) => typeof v !== 'function'));

export async function setupPlugin(joplin: PluginApi, deps: Deps = {}): Promise<void> {
	const t = messagesFor(await joplin.settings.globalValue('locale'));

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
			public: true,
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
		[CONFIRM_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section: SECTION,
			label: t.confirmMoveLabel,
			description: t.confirmMoveDescription,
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

	const desktop = (deps.platform ?? 'desktop') === 'desktop';
	if (desktop && (await joplin.settings.value(TREE_SETTING)) !== false) await setupTree(joplin, t, deps);
	if (await joplin.settings.value(TIMESTAMP_SETTING)) await setupTimestamp(joplin, SECTION, deps.timestamp);
}

/** The notebook tree panel with synced order, favorites and colors (desktop). */
async function setupTree(joplin: PluginApi, t: Messages, deps: Deps): Promise<void> {
	const every = deps.every ?? ((fn, ms) => { setInterval(() => { void fn(); }, ms); });
	const texts = webviewTexts(t);

	// ---- State -------------------------------------------------------------
	const undoStack: Change[][] = [];
	let lastSignature = '';
	let lastSelected = '';
	let expanded = new Set<string>();
	try {
		const parsed = JSON.parse(String((await joplin.settings.value(EXPANDED_SETTING)) || '[]'));
		if (Array.isArray(parsed)) expanded = new Set(parsed.filter(x => typeof x === 'string'));
	} catch {
		// A broken value starts with everything collapsed.
	}
	const saveExpanded = () => joplin.settings.setValue(EXPANDED_SETTING, JSON.stringify([...expanded]));

	const load = async (): Promise<Loaded> => {
		const all: FolderEntry[] = [];
		for (let page = 1; ; page++) {
			const result = await joplin.data.get(['folders'], { fields: FIELDS, page, limit: PAGE_SIZE });
			all.push(...(result?.items ?? []));
			if (!result?.has_more) break;
		}
		const folders = liveFolders(all);
		const metas = new Map<string, ReadMeta>();
		for (const f of folders) {
			if (typeof f.user_data === 'string') metas.set(f.id, metaFromUserData(f.user_data, PLUGIN_ID));
			else metas.set(f.id, readMeta(await joplin.data.userDataGet(ModelType.Folder, f.id, META_KEY)));
		}
		return { folders, metas };
	};

	const selectedId = async (): Promise<string> => {
		try {
			return (await joplin.workspace.selectedFolder())?.id ?? '';
		} catch {
			return '';
		}
	};

	const state = async (notice = '', data?: Loaded) => {
		const loaded = data ?? (await load());
		const selected = await selectedId();
		if (selected && selected !== lastSelected) {
			const before = expanded.size;
			for (const id of ancestorIds(loaded.folders, selected)) expanded.add(id);
			if (expanded.size !== before) await saveExpanded();
		}
		lastSelected = selected;
		lastSignature = signature(loaded.folders, selected);
		const metas = new Map([...loaded.metas].map(([id, r]) => [id, r.meta]));
		const view = buildView(loaded.folders, metas, expanded, selected);
		return { ...view, canUndo: undoStack.length > 0, notice, t: texts, colors: COLORS };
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
		undoStack.push(plan.changes);
		if (undoStack.length > MAX_UNDO) undoStack.shift();
		return '';
	};

	const currentState = (data: Loaded, id: string): Change['before'] | null => {
		const f = data.folders.find(x => x.id === id);
		return f ? { parent_id: f.parent_id, meta: data.metas.get(id)?.meta ?? {} } : null;
	};

	const sameState = (a: Change['before'] | null, b: Change['before']) =>
		!!a && a.parent_id === b.parent_id && JSON.stringify(storedMeta(a.meta)) === JSON.stringify(storedMeta(b.meta));

	const undo = async (): Promise<string> => {
		const last = undoStack[undoStack.length - 1];
		if (!last) return t.undoNothing;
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
		const data = await load();
		if (signature(data.folders, await selectedId()) === lastSignature) return;
		joplin.views.panels.postMessage(panel, { type: 'state', state: await state('', data) });
	});

	every(async () => {
		try {
			if (await joplin.views.panels.visible(panel)) await push();
		} catch (error) {
			console.info('notebook-multitool: refresh failed', error);
		}
	}, POLL_MS);
	await joplin.workspace.onSyncComplete(() => push());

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

