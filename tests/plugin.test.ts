import { setupPlugin, PLUGIN_ID, PANEL_ID, TOGGLE_COMMAND, UNDO_COMMAND, REMOVE_DATA_COMMAND, CONFIRM_SETTING, EXPANDED_SETTING, TREE_SETTING, TIMESTAMP_SETTING, SHOW_NOTES_SETTING, SHOW_TAGS_SETTING, SEARCH_DIALOG_ID, COMBINE_DIALOG_ID, SIDEBAR_SETTING, SIDEBAR_COMMAND, TRASH_FOLDER_ID, SUBPAGES_SETTING, SUBPAGE_DIALOG_ID } from '../src/plugin';
import { STORE_TAG_PREFIX, SEARCH_KEY } from '../src/searchStore';
import { COMMAND_NAME as STAMP_COMMAND } from '../src/timestamp/feature';
import { THEME_SETTING, TOGGLE_STYLE_COMMAND } from '../src/theme/feature';
import { MenuItemLocation, ModelType, SettingItemType } from 'api/types';

interface Folder { id: string; parent_id: string; title: string; deleted_time?: number; share_id?: string; meta?: any }

interface FakeOpts {
	folders?: Folder[];
	locale?: string;
	confirm?: boolean;
	/** Answers of showMessageBox in order: 0 = OK, 1 = Cancel. */
	answers?: number[];
	/** The data API does not return the user_data field. */
	noUserDataField?: boolean;
	selected?: string;
	/** userDataSet throws for this notebook. */
	failFor?: string;
	/** Stored setting values, e.g. feature switches. */
	values?: Record<string, any>;
	platform?: 'desktop' | 'mobile';
	/** Notes (0.3). */
	notes?: { id: string; parent_id: string; title: string; is_todo?: number; deleted_time?: number; body?: string; markup_language?: number }[];
	selectedNote?: string;
	/** Joplin's global settings, e.g. the note sort order. */
	globals?: Record<string, any>;
	/** Tags; `search` = a stored virtual notebook (plugin user data on the tag). */
	tags?: { id: string; title: string; notes?: string[]; search?: any }[];
	/** Query -> note ids returned by the search API. */
	searchResults?: Record<string, string[]>;
	/** What the dialog returns, in order. */
	dialogResults?: any[];
	/** Creating a note fails (read-only shared notebook). */
	failCreate?: boolean;
	/** Moving this note to the trash fails. */
	failTrash?: string;
	/** Joplin saves ui.layout later: toggleSideBar does not change it at once. */
	lateLayout?: boolean;
	/** The panel is visible (default true). */
	panelVisible?: boolean;
}

function fakeJoplin(opts: FakeOpts = {}) {
	let clock = 1;
	const folders = new Map<string, any>();
	const store = (id: string, key: string, value: any) => {
		const f = folders.get(id);
		const ud = f.user_data ? JSON.parse(f.user_data) : {};
		ud[PLUGIN_ID] = ud[PLUGIN_ID] || {};
		if (value === undefined) delete ud[PLUGIN_ID][key];
		else ud[PLUGIN_ID][key] = { v: value, t: clock };
		f.user_data = JSON.stringify(ud);
		f.updated_time = ++clock;
	};
	for (const f of opts.folders ?? []) {
		folders.set(f.id, { id: f.id, parent_id: f.parent_id, title: f.title, deleted_time: f.deleted_time ?? 0, share_id: f.share_id ?? '', updated_time: 1, user_data: '' });
		if (f.meta) store(f.id, 'm', f.meta);
	}
	const writes: { name: string; args: any[] }[] = [];
	const calls: { name: string; args: any[] }[] = [];
	const settings: Record<string, any> = { [CONFIRM_SETTING]: opts.confirm ?? true, [EXPANDED_SETTING]: '[]', [TREE_SETTING]: true, [TIMESTAMP_SETTING]: false, ...opts.values };
	const answers = [...(opts.answers ?? [])];
	const commands: Record<string, any> = {};
	const posted: any[] = [];
	const onMessage: Record<string, (msg: any) => Promise<any>> = {};
	let onSync: (() => any) | null = null;
	const changeHandlers: ((event: { keys: string[] }) => any)[] = [];
	let panelVisible = opts.panelVisible ?? true;
	let selected = opts.selected ?? '';
	let selectedNote = opts.selectedNote ?? '';
	const notes = new Map<string, any>((opts.notes ?? []).map(n => [n.id, { is_todo: 0, todo_completed: 0, deleted_time: 0, user_updated_time: 1, body: '', markup_language: 1, ...n }]));
	const noteGets: string[] = [];
	const tags = new Map<string, any>();
	const tagData = (id: string, key: string, value: any) => {
		const tag = tags.get(id);
		const ud = tag.user_data ? JSON.parse(tag.user_data) : {};
		ud[PLUGIN_ID] = ud[PLUGIN_ID] || {};
		if (value === undefined) delete ud[PLUGIN_ID][key];
		else ud[PLUGIN_ID][key] = { v: value, t: clock };
		tag.user_data = JSON.stringify(ud);
		tag.updated_time = ++clock;
	};
	for (const t of opts.tags ?? []) {
		tags.set(t.id, { id: t.id, title: t.title, notes: [...(t.notes ?? [])], user_data: '', updated_time: 1 });
		if (t.search !== undefined) tagData(t.id, SEARCH_KEY, t.search);
	}
	let created = 0;
	const userDataGets: string[] = [];
	const searches: string[] = [];
	const dialogResults = [...(opts.dialogResults ?? [])];
	const pick = (n: any, fields?: string[]) => { const item: any = {}; for (const field of fields ?? Object.keys(n)) item[field] = n[field]; return item; };
	const record = (name: string) => async (...args: any[]) => { calls.push({ name, args }); };
	const meta = (id: string) => {
		const ud = folders.get(id).user_data;
		return ud ? JSON.parse(ud)[PLUGIN_ID]?.m?.v : undefined;
	};

	const api = {
		settings: {
			registerSection: record('registerSection'),
			registerSettings: record('registerSettings'),
			value: async (key: string) => settings[key],
			setValue: async (key: string, value: any) => { settings[key] = value; },
			globalValue: async (key: string) => (key === 'locale' ? opts.locale ?? 'en_GB' : opts.globals?.[key]),
			onChange: async (cb: any) => { changeHandlers.push(cb); },
		},
		plugins: { dataDir: async () => '/data' },
		window: { loadChromeCssFile: record('loadChromeCssFile'), loadNoteCssFile: record('loadNoteCssFile') },
		shouldUseDarkColors: async () => true,
		commands: {
			register: async (cmd: any) => { commands[cmd.name] = cmd; },
			execute: async (name: string, ...args: any[]) => {
				calls.push({ name: `execute:${name}`, args });
				if (name === 'openFolder') selected = args[0];
				if (name === 'openNote') selectedNote = args[0];
				if (name === 'restoreNote') for (const id of args[0]) notes.get(id).deleted_time = 0;
				if (name === 'toggleSideBar' && opts.globals?.['ui.layout'] && !opts.lateLayout) {
					const side = opts.globals['ui.layout'].children.find((c: any) => c.key === 'sideBar');
					side.visible = side.visible === false;
				}
			},
		},
		workspace: {
			selectedFolder: async () => (selected ? { id: selected } : null),
			onSyncComplete: async (cb: any) => { onSync = cb; },
			onNoteSelectionChange: async () => undefined,
			selectedNote: async () => (selectedNote ? { id: selectedNote } : null),
		},
		data: {
			get: async (path: string[], query: any) => {
				if (path.length === 3 && path[0] === 'folders' && path[2] === 'notes') {
					noteGets.push(path[1]);
					// Like Joplin 3.7.24 (measured, and in its code: include_deleted === "1"): trash only with the string '1'.
					const items = [...notes.values()].filter(n => n.parent_id === path[1] && (!n.deleted_time || query?.include_deleted === '1')).map(n => {
						const item: any = {};
						for (const field of query?.fields ?? Object.keys(n)) item[field] = n[field];
						return item;
					});
					return { items, has_more: false };
				}
				if (path.length === 1 && path[0] === 'notes') {
					const all = [...notes.values()];
					const start = ((query?.page ?? 1) - 1) * (query?.limit ?? 100);
					return { items: all.slice(start, start + (query?.limit ?? 100)).map(n => pick(n, query?.fields)), has_more: start + (query?.limit ?? 100) < all.length };
				}
				if (path.length === 1 && path[0] === 'tags') return { items: [...tags.values()].map(t => pick(t, query?.fields ?? ['id', 'title'])), has_more: false };
				if (path.length === 3 && path[0] === 'tags') {
					const tag = tags.get(path[1]);
					return { items: (tag?.notes ?? []).map((id: string) => pick(notes.get(id), query?.fields)), has_more: false };
				}
				if (path.length === 3 && path[0] === 'notes' && path[2] === 'tags') {
					return { items: [...tags.values()].filter(t => t.notes.includes(path[1])).map(t => ({ id: t.id, title: t.title })), has_more: false };
				}
				if (path.length === 1 && path[0] === 'search') {
					searches.push(query.query);
					return { items: (opts.searchResults?.[query.query] ?? []).map(id => pick(notes.get(id), query?.fields)), has_more: false };
				}
				if (path.length === 2 && path[0] === 'notes') {
					const n = notes.get(path[1]);
					if (!n) throw new Error('Not Found');
					return pick(n, query?.fields ?? ['id', 'title', 'parent_id']);
				}
				if (path.length !== 1 || path[0] !== 'folders') throw new Error(`unexpected get ${path}`);
				const all = [...folders.values()];
				const limit = query?.limit ?? 100;
				const page = query?.page ?? 1;
				const items = all.slice((page - 1) * limit, page * limit).map(f => {
					const item: any = {};
					for (const field of query?.fields ?? Object.keys(f)) {
						if (field === 'user_data' && opts.noUserDataField) continue;
						item[field] = f[field];
					}
					return item;
				});
				return { items, has_more: page * limit < all.length };
			},
			post: async (path: string[], _q: any, body: any) => {
				writes.push({ name: 'post', args: [path, body] });
				if (path.length === 1 && path[0] === 'tags') {
					if ([...tags.values()].some(t => t.title === body.title)) throw new Error('The tag already exists');
					const id = `tag${++created}`;
					tags.set(id, { id, title: body.title, notes: [], user_data: '', updated_time: ++clock });
					return { id, title: body.title };
				}
				if (path.length === 3 && path[0] === 'tags' && path[2] === 'notes') { tags.get(path[1]).notes.push(body.id); return {}; }
				if (path.length === 1 && path[0] === 'notes') {
					if (opts.failCreate) throw new Error('read-only');
					const id = `new${++created}`;
					notes.set(id, { is_todo: 0, todo_completed: 0, deleted_time: 0, user_updated_time: ++clock, markup_language: 1, ...body, id });
					return { id };
				}
				throw new Error(`unexpected post ${path}`);
			},
			delete: async (path: string[], query?: any) => {
				writes.push({ name: 'del', args: [path, query] });
				if (path[0] === 'tags') { tags.delete(path[1]); return; }
				if (path[0] === 'notes') { if (opts.failTrash === path[1]) throw new Error('read-only'); notes.get(path[1]).deleted_time = ++clock; return; }
				throw new Error(`unexpected delete ${path}`);
			},
			put: async (path: string[], _q: any, body: any) => {
				writes.push({ name: 'put', args: [path, body] });
				if (path[0] === 'notes') { Object.assign(notes.get(path[1]), body); return; }
				const f = folders.get(path[1]);
				Object.assign(f, body);
				f.updated_time = ++clock;
			},
			userDataGet: async (type: ModelType, id: string, key: string) => {
				if (type === ModelType.Tag) {
					userDataGets.push(id);
					const ud = tags.get(id)?.user_data;
					return ud ? JSON.parse(ud)[PLUGIN_ID]?.[key]?.v : undefined;
				}
				expect(type).toBe(ModelType.Folder);
				const ud = folders.get(id).user_data;
				return ud ? JSON.parse(ud)[PLUGIN_ID]?.[key]?.v : undefined;
			},
			userDataSet: async (type: ModelType, id: string, key: string, value: any) => {
				if (type === ModelType.Tag) { writes.push({ name: 'tagSet', args: [id, key, value] }); tagData(id, key, value); return; }
				expect(type).toBe(ModelType.Folder);
				if (id === opts.failFor) throw new Error('disk full');
				writes.push({ name: 'set', args: [id, key, value] });
				store(id, key, value);
			},
			userDataDelete: async (type: ModelType, id: string, key: string) => {
				expect(type).toBe(ModelType.Folder);
				writes.push({ name: 'delete', args: [id, key] });
				store(id, key, undefined);
			},
		},
		views: {
			panels: {
				create: async (id: string) => { calls.push({ name: 'panels.create', args: [id] }); return 'panel'; },
				setHtml: record('panels.setHtml'),
				addScript: record('panels.addScript'),
				onMessage: async (h: string, cb: any) => { onMessage[h] = cb; },
				postMessage: (_h: string, msg: any) => { posted.push(msg); },
				visible: async () => panelVisible,
				show: async (...args: any[]) => { calls.push({ name: 'panels.show', args }); panelVisible = args[1] !== false; },
			},
			menuItems: { create: record('menuItems.create') },
			toolbarButtons: { create: record('toolbarButtons.create') },
			dialogs: {
				create: async (id: string) => id,
				setFitToContent: record('dialogs.setFitToContent'),
				setButtons: record('dialogs.setButtons'),
				setHtml: record('dialogs.setHtml'),
				addScript: record('dialogs.addScript'),
				open: async (handle: string) => { calls.push({ name: 'dialogs.open', args: [handle] }); return dialogResults.shift() ?? { id: 'cancel' }; },
				showMessageBox: async (message: string) => { calls.push({ name: 'showMessageBox', args: [message] }); return answers.shift() ?? 0; },
				showToast: record('showToast'),
			},
		},
	};
	let tick: (() => Promise<void>) | null = null;
	// Every repeating job (tree refresh, style check) runs on tick().
	const jobs: (() => Promise<void>)[] = [];
	tick = async () => { for (const job of jobs) await job(); };
	const deps = { every: (fn: () => Promise<void>) => { jobs.push(fn); }, platform: opts.platform, writeFile: async () => undefined };
	return {
		api, deps, calls, writes, commands, posted, settings, meta, folders, notes, noteGets, searches, tags, userDataGets,
		/** Virtual notebooks as stored: hidden tags with their user data. */
		stored: () => [...tags.values()].filter(t => t.title.startsWith(STORE_TAG_PREFIX)).map(t => ({ id: t.id, ...(t.user_data ? JSON.parse(t.user_data)[PLUGIN_ID]?.[SEARCH_KEY]?.v : {}) })),
		externalTag: (id: string, title: string, search?: any) => { tags.set(id, { id, title, notes: [], user_data: '', updated_time: ++clock }); if (search !== undefined) tagData(id, SEARCH_KEY, search); },
		externalSearch: (id: string, search: any) => tagData(id, SEARCH_KEY, search),
		send: (msg: any) => onMessage.panel(msg),
		/** The user changes a setting on the options page. */
		changeSetting: async (key: string, value: any) => { settings[key] = value; for (const cb of changeHandlers) await cb({ keys: [key] }); },
		sync: () => (onSync as any)(),
		tick: () => (tick as any)(),
		externalChange: (id: string, change: any) => { Object.assign(folders.get(id), change); folders.get(id).updated_time = ++clock; },
		externalMeta: (id: string, value: any) => store(id, 'm', value),
		/** Subpages (0.4): what is stored at the notebook under key h. */
		hier: (id: string) => { const ud = folders.get(id).user_data; return ud ? JSON.parse(ud)[PLUGIN_ID]?.h?.v : undefined; },
		externalHier: (id: string, value: any) => store(id, 'h', value),
	};
}

const basic: Folder[] = [
	{ id: 'w', parent_id: '', title: 'Work' },
	{ id: 'w1', parent_id: 'w', title: 'Projects' },
	{ id: 'p', parent_id: '', title: 'Private' },
	{ id: 'a', parent_id: '', title: 'Archive' },
];

async function start(opts: FakeOpts = {}) {
	const f = fakeJoplin({ folders: basic, ...opts });
	await setupPlugin(f.api as any, f.deps);
	return f;
}

const ids = (state: any) => state.rows.map((r: any) => r.id);

describe('setup', () => {
	test('creates the panel with its script and the menu items', async () => {
		const f = await start();
		expect(f.calls.find(c => c.name === 'panels.create')?.args).toEqual([PANEL_ID]);
		expect(f.calls.filter(c => c.name === 'panels.addScript').map(c => c.args[1])).toEqual(['./webview/panel.css', './webview/panel.js']);
		const menus = f.calls.filter(c => c.name === 'menuItems.create').map(c => [c.args[1], c.args[2]]);
		expect(menus).toEqual(expect.arrayContaining([[TOGGLE_COMMAND, MenuItemLocation.View], [REMOVE_DATA_COMMAND, MenuItemLocation.Tools]]));
		expect(Object.keys(f.commands)).toEqual(expect.arrayContaining([TOGGLE_COMMAND, UNDO_COMMAND, REMOVE_DATA_COMMAND]));
	});

	test('the confirm setting is public and on; the expanded state is local and hidden', async () => {
		const f = await start();
		const registered = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(registered[CONFIRM_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: true, public: true });
		expect(registered[EXPANDED_SETTING]).toMatchObject({ public: false });
		expect(registered[EXPANDED_SETTING].isGlobal).not.toBe(true);
	});

	test('the toggle command shows or hides the panel', async () => {
		const f = await start();
		await f.commands[TOGGLE_COMMAND].execute();
		expect(f.calls.find(c => c.name === 'panels.show')?.args).toEqual(['panel', false]);
	});
});

describe('features', () => {
	test('every feature has a public on/off switch: the tree is on, the timestamp is off', async () => {
		const f = await start();
		const registered = f.calls.find(c => c.name === 'registerSettings')?.args[0];
		expect(registered[TREE_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: true, public: true });
		expect(registered[TIMESTAMP_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: false, public: true });
	});

	test('the feature switches come first in the settings, then the options', async () => {
		const f = await start({ values: { [TIMESTAMP_SETTING]: true } });
		const order = f.calls.filter(c => c.name === 'registerSettings').flatMap(c => Object.keys(c.args[0]));
		const pos = (k: string) => order.indexOf(k);
		expect(pos(TREE_SETTING)).toBeLessThan(pos(TIMESTAMP_SETTING));
		expect(pos(TIMESTAMP_SETTING)).toBeLessThan(pos(THEME_SETTING));
		expect(pos(THEME_SETTING)).toBeLessThan(pos(CONFIRM_SETTING));
	});

	test('the timestamp is off by default: no command, no button', async () => {
		const f = await start();
		expect(f.commands[STAMP_COMMAND]).toBeUndefined();
		expect(f.calls.some(c => c.name === 'toolbarButtons.create')).toBe(false);
	});

	test('switched on, the timestamp command and button exist next to the tree', async () => {
		const f = await start({ values: { [TIMESTAMP_SETTING]: true } });
		expect(f.commands[STAMP_COMMAND]).toBeDefined();
		expect(f.calls.some(c => c.name === 'toolbarButtons.create')).toBe(true);
		expect(f.commands[TOGGLE_COMMAND]).toBeDefined();
	});

	test('the tree switched off: no panel, no tree commands', async () => {
		const f = await start({ values: { [TREE_SETTING]: false } });
		expect(f.calls.some(c => c.name === 'panels.create')).toBe(false);
		expect(f.commands[TOGGLE_COMMAND]).toBeUndefined();
	});

	test('the notDIRK style exists on desktop, off by default, with a View menu command', async () => {
		const f = await start();
		const all = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(all[THEME_SETTING]).toMatchObject({ value: false, public: true });
		expect(f.commands[TOGGLE_STYLE_COMMAND]).toBeDefined();
		expect(f.calls.some(c => c.name === 'loadChromeCssFile')).toBe(false);
	});

	test('on mobile the tree switch is hidden: the tree only exists on desktop', async () => {
		const f = await start({ platform: 'mobile' });
		const all = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(all[TREE_SETTING].public).toBe(false);
		expect(all[TIMESTAMP_SETTING].public).toBe(true);
	});

	test('on mobile there is no notDIRK style (the window API is desktop only)', async () => {
		const f = await start({ platform: 'mobile' });
		expect(f.commands[TOGGLE_STYLE_COMMAND]).toBeUndefined();
	});

	test('on mobile there is no tree (desktop only), but the timestamp works', async () => {
		const f = await start({ platform: 'mobile', values: { [TIMESTAMP_SETTING]: true } });
		expect(f.calls.some(c => c.name === 'panels.create')).toBe(false);
		expect(f.commands[TOGGLE_COMMAND]).toBeUndefined();
		expect(f.commands[STAMP_COMMAND]).toBeDefined();
	});
});

describe('loading', () => {
	test('ready returns the top level sorted by title, in the Joplin language', async () => {
		const f = await start({ locale: 'de_DE' });
		const state = await f.send({ type: 'ready' });
		expect(ids(state)).toEqual(['a', 'p', 'w']);
		expect(state.t.undo).toBe('Rückgängig');
		expect(state.canUndo).toBe(false);
	});

	test('more notebooks than one page are all loaded', async () => {
		const many = Array.from({ length: 250 }, (_, i) => ({ id: `n${i}`, parent_id: '', title: `N ${i}` }));
		const f = await start({ folders: many });
		expect((await f.send({ type: 'ready' })).rows).toHaveLength(250);
	});

	test('notebooks in the trash are not shown', async () => {
		const f = await start({ folders: [...basic, { id: 't', parent_id: '', title: 'Trashed', deleted_time: 5 }] });
		expect(ids(await f.send({ type: 'ready' }))).not.toContain('t');
	});

	test('without the user_data field the data is read per notebook', async () => {
		const f = await start({ noUserDataField: true, folders: [...basic.slice(0, 3), { id: 'a', parent_id: '', title: 'Archive', meta: { v: 1, o: 1, f: true } }] });
		const state = await f.send({ type: 'ready' });
		expect(ids(state)[0]).toBe('a');
		expect(state.favorites.map((x: any) => x.id)).toEqual(['a']);
	});

	test('the parents of the selected notebook are expanded', async () => {
		const f = await start({ selected: 'w1' });
		const state = await f.send({ type: 'ready' });
		expect(ids(state)).toEqual(['a', 'p', 'w', 'w1']);
		expect(state.rows.find((r: any) => r.id === 'w1').selected).toBe(true);
	});

	test('toggle expands a notebook and keeps that locally', async () => {
		const f = await start();
		const state = await f.send({ type: 'toggle', id: 'w' });
		expect(ids(state)).toEqual(['a', 'p', 'w', 'w1']);
		expect(JSON.parse(f.settings[EXPANDED_SETTING])).toEqual(['w']);
		expect(ids(await f.send({ type: 'toggle', id: 'w' }))).toEqual(['a', 'p', 'w']);
	});

	test('open selects the notebook in Joplin', async () => {
		const f = await start();
		await f.send({ type: 'open', id: 'p' });
		expect(f.calls.find(c => c.name === 'execute:openFolder')?.args).toEqual(['p']);
	});
});

describe('refresh', () => {
	test('a change from outside is pushed to the panel; no change, no message', async () => {
		const f = await start();
		await f.send({ type: 'ready' });
		await f.tick();
		expect(f.posted).toHaveLength(0);
		f.externalChange('p', { title: 'Personal' });
		await f.tick();
		expect(f.posted).toHaveLength(1);
		expect(f.posted[0].state.rows.map((r: any) => r.title)).toContain('Personal');
	});

	test('a finished sync pushes the new state', async () => {
		const f = await start();
		await f.send({ type: 'ready' });
		f.externalMeta('w', { v: 1, o: -5 });
		await f.sync();
		expect(f.posted[f.posted.length - 1].state.rows[0].id).toBe('w');
	});
});

describe('drop', () => {
	test('reordering writes only synced data, no parent change and no question', async () => {
		const f = await start();
		const state = await f.send({ type: 'drop', dragId: 'w', targetId: 'a', where: 'before' });
		expect(ids(state)).toEqual(['w', 'a', 'p']);
		expect(f.writes.every(w => w.name === 'set')).toBe(true);
		expect(f.calls.some(c => c.name === 'showMessageBox')).toBe(false);
		expect(state.canUndo).toBe(true);
	});

	test('moving into another notebook asks first and then changes the parent', async () => {
		const f = await start({ answers: [0] });
		const state = await f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' });
		expect(f.calls.find(c => c.name === 'showMessageBox')?.args[0]).toMatch(/Private.*Work/);
		expect(f.writes).toContainEqual({ name: 'put', args: [['folders', 'p'], { parent_id: 'w' }] });
		expect(ids(state)).toEqual(['a', 'w', 'w1', 'p']);
	});

	test('cancelling the question writes nothing', async () => {
		const f = await start({ answers: [1] });
		await f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' });
		expect(f.writes).toEqual([]);
	});

	test('without the confirm setting there is no question', async () => {
		const f = await start({ confirm: false });
		await f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' });
		expect(f.calls.some(c => c.name === 'showMessageBox')).toBe(false);
		expect(f.folders.get('p').parent_id).toBe('w');
	});

	test('the drop is planned on fresh data, not on what the panel showed', async () => {
		const f = await start({ confirm: false });
		await f.send({ type: 'ready' });
		// Meanwhile a sync moved Work below Private.
		f.externalChange('w', { parent_id: 'p' });
		const state = await f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' });
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe(state.t.noticeInvalid);
	});

	test('two quick drops run one after the other and cannot build a loop', async () => {
		const f = await start({ confirm: false });
		await Promise.all([
			f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' }),
			f.send({ type: 'drop', dragId: 'w', targetId: 'p', where: 'inside' }),
		]);
		expect([f.folders.get('p').parent_id, f.folders.get('w').parent_id]).toEqual(['w', '']);
	});

	test('a shared notebook cannot be left by drag and drop', async () => {
		const f = await start({ folders: [...basic, { id: 's', parent_id: '', title: 'Shared', share_id: 'S' }, { id: 's1', parent_id: 's', title: 'In', share_id: 'S' }] });
		const state = await f.send({ type: 'drop', dragId: 's1', targetId: 'w', where: 'inside' });
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe(state.t.noticeShared);
	});

	test('data of a newer version is not overwritten', async () => {
		const f = await start({ folders: [...basic.slice(0, 3), { id: 'a', parent_id: '', title: 'Archive', meta: { v: 3, o: 1 } }] });
		const state = await f.send({ type: 'favorite', id: 'a' });
		expect(f.writes.filter(w => w.args[0] === 'a')).toEqual([]);
		expect(state.notice).toBe(state.t.noticeReadonly);
	});

	test('if a write fails, the writes before it are undone and the user is told', async () => {
		// Numbering the top level writes a, w, p in order; p fails.
		const f = await start({ failFor: 'p' });
		const state = await f.send({ type: 'drop', dragId: 'w', targetId: 'a', where: 'before' });
		expect(state.notice).toMatch(/disk full/);
		for (const id of ['a', 'w', 'p']) expect(f.meta(id)).toBeUndefined();
		expect(state.canUndo).toBe(false);
	});
});

describe('favorites and colors', () => {
	test('favorite toggles and shows in the favorites list', async () => {
		const f = await start();
		let state = await f.send({ type: 'favorite', id: 'w1' });
		expect(f.meta('w1')).toEqual({ v: 1, f: true });
		expect(state.favorites).toEqual([{ id: 'w1', title: 'Projects', path: 'Work', color: undefined }]);
		state = await f.send({ type: 'favorite', id: 'w1' });
		expect(f.meta('w1')).toBeUndefined();
		expect(state.favorites).toEqual([]);
	});

	test('color sets and clears; an unknown color is refused', async () => {
		const f = await start();
		await f.send({ type: 'color', id: 'w', color: 'teal' });
		expect(f.meta('w')).toEqual({ v: 1, c: 'teal' });
		await f.send({ type: 'color', id: 'w', color: null });
		expect(f.meta('w')).toBeUndefined();
		const state = await f.send({ type: 'color', id: 'w', color: 'url(x)' });
		expect(state.notice).toBe(state.t.noticeInvalid);
	});
});

describe('undo', () => {
	test('undo restores parent and synced data', async () => {
		const f = await start({ confirm: false });
		await f.send({ type: 'drop', dragId: 'p', targetId: 'w', where: 'inside' });
		const state = await f.send({ type: 'undo' });
		expect(f.folders.get('p').parent_id).toBe('');
		expect(ids(state)).toEqual(['a', 'p', 'w', 'w1']);
		expect(state.canUndo).toBe(false);
		expect(f.meta('p')).toBeUndefined();
	});

	test('the undo command does the same', async () => {
		const f = await start();
		await f.send({ type: 'favorite', id: 'a' });
		await f.commands[UNDO_COMMAND].execute();
		expect(f.meta('a')).toBeUndefined();
	});

	test('undo refuses if the notebook changed since, and keeps the newer state', async () => {
		const f = await start();
		await f.send({ type: 'favorite', id: 'a' });
		f.externalMeta('a', { v: 1, f: true, c: 'red' });
		const state = await f.send({ type: 'undo' });
		expect(state.notice).toBe(state.t.undoStale);
		expect(f.meta('a')).toEqual({ v: 1, f: true, c: 'red' });
	});
});

describe('remove plugin data', () => {
	test('after confirming, our data is deleted from every notebook that has some', async () => {
		// 'a' holds data of a newer version with no field this version knows: it is ours too.
		const f = await start({ answers: [0], folders: [...basic.slice(0, 3), { id: 'a', parent_id: '', title: 'Archive', meta: { v: 3, x: 'future' } }] });
		await f.send({ type: 'favorite', id: 'w' });
		f.writes.length = 0;
		await f.commands[REMOVE_DATA_COMMAND].execute();
		expect(f.writes.map(w => w.args[0]).sort()).toEqual(['a', 'w']);
		expect(f.writes.every(w => w.name === 'delete')).toBe(true);
		expect(f.calls.find(c => c.name === 'showToast')?.args[0].message).toMatch(/2/);
	});

	test('cancelling deletes nothing', async () => {
		const f = await start({ answers: [1], folders: [{ id: 'a', parent_id: '', title: 'A', meta: { v: 1, f: true } }] });
		await f.commands[REMOVE_DATA_COMMAND].execute();
		expect(f.writes).toEqual([]);
	});
});

describe('icon (0.3)', () => {
	test('the menu sends an icon: it is stored as version 2 and shown', async () => {
		const f = await start();
		const state = await f.send({ type: 'icon', id: 'p', icon: '🏠' });
		expect(f.writes.find(w => w.args[0] === 'p')).toMatchObject({ name: 'set', args: ['p', 'm', { v: 2, i: '🏠' }] });
		expect(state.rows.find((r: any) => r.id === 'p').icon).toBe('🏠');
		expect(state.icons).toContain('🏠');
	});

	test('no icon removes it; with nothing else set the data is deleted', async () => {
		const f = await start();
		await f.send({ type: 'icon', id: 'p', icon: '🏠' });
		await f.send({ type: 'icon', id: 'p', icon: null });
		expect(f.writes[f.writes.length - 1]).toMatchObject({ name: 'delete', args: ['p', 'm'] });
	});

	test('text instead of an emoji is refused', async () => {
		const f = await start();
		const state = await f.send({ type: 'icon', id: 'p', icon: 'Hallo' });
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe(state.t.noticeInvalid);
	});
});

describe('notes in the tree (0.3)', () => {
	const notes = [
		{ id: 'n1', parent_id: 'w', title: 'Kick-off', user_updated_time: 5 },
		{ id: 'n2', parent_id: 'w', title: 'Agenda', user_updated_time: 9 },
		{ id: 'n3', parent_id: 'p', title: 'Private note' },
		{ id: 'nx', parent_id: 'w', title: 'Deleted', deleted_time: 3 },
	];

	test('a public setting, on by default', async () => {
		const f = await start();
		const all = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(all[SHOW_NOTES_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: true, public: true });
	});

	test("expanding a notebook shows its notes after its child notebooks, sorted like Joplin's list", async () => {
		const f = await start({ notes, globals: { 'notes.sortOrder.field': 'user_updated_time', 'notes.sortOrder.reverse': true } });
		const state = await f.send({ type: 'toggle', id: 'w' });
		expect(state.rows.map((r: any) => [r.id, r.kind])).toEqual([
			['a', 'folder'], ['p', 'folder'], ['w', 'folder'], ['w1', 'folder'], ['n2', 'note'], ['n1', 'note'],
		]);
	});

	test('only notes of expanded notebooks are loaded', async () => {
		const f = await start({ notes });
		f.noteGets.length = 0;
		await f.send({ type: 'toggle', id: 'w' });
		expect([...new Set(f.noteGets)]).toEqual(['w']);
	});

	test('clicking a note opens it, and it is marked', async () => {
		const f = await start({ notes });
		await f.send({ type: 'toggle', id: 'w' });
		const state = await f.send({ type: 'openNote', id: 'n1' });
		expect(f.calls.find(c => c.name === 'execute:openNote')?.args).toEqual(['n1']);
		expect(state.rows.find((r: any) => r.id === 'n1').selected).toBe(true);
	});

	test('a note renamed elsewhere updates the open panel', async () => {
		const f = await start({ notes });
		await f.send({ type: 'toggle', id: 'w' });
		f.notes.get('n1').title = 'Renamed';
		f.notes.get('n1').updated_time = 99;
		await f.tick();
		const last = f.posted[f.posted.length - 1];
		expect(last.state.rows.find((r: any) => r.id === 'n1').title).toBe('Renamed');
	});

	test('switched off: no notes are loaded and leaf notebooks have no twisty', async () => {
		const f = await start({ notes, values: { [SHOW_NOTES_SETTING]: false } });
		const state = await f.send({ type: 'toggle', id: 'w' });
		expect(f.noteGets).toEqual([]);
		expect(state.rows.some((r: any) => r.kind === 'note')).toBe(false);
		expect(state.rows.find((r: any) => r.id === 'p').hasChildren).toBe(false);
	});
});

describe('moving notes (0.3)', () => {
	const notes = [{ id: 'n1', parent_id: 'w', title: 'Kick-off' }];

	test('a note dropped on a notebook moves there after confirming, and the notebook opens', async () => {
		const f = await start({ notes, answers: [0] });
		await f.send({ type: 'toggle', id: 'w' });
		const state = await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		expect(f.calls.find(c => c.name === 'showMessageBox')?.args[0]).toMatch(/Kick-off[^]*Private/);
		expect(f.writes).toEqual([{ name: 'put', args: [['notes', 'n1'], { parent_id: 'p' }] }]);
		expect(state.rows.find((r: any) => r.id === 'n1')?.parentId).toBe('p');
	});

	test('a note move can be undone, unless the note was moved again meanwhile', async () => {
		const f = await start({ notes, confirm: false });
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		const state = await f.send({ type: 'undo' });
		expect(f.notes.get('n1').parent_id).toBe('w');
		expect(state.canUndo).toBe(false);
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		f.notes.get('n1').parent_id = 'a';
		const stale = await f.send({ type: 'undo' });
		expect(f.notes.get('n1').parent_id).toBe('a');
		expect(stale.notice).toBe(stale.t.undoStale);
	});

	test('cancelled: nothing is written', async () => {
		const f = await start({ notes, answers: [1] });
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		expect(f.writes).toEqual([]);
	});

	test('without the confirm setting it moves at once', async () => {
		const f = await start({ notes, confirm: false });
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		expect(f.calls.some(c => c.name === 'showMessageBox')).toBe(false);
		expect(f.notes.get('n1').parent_id).toBe('p');
	});

	test('into or out of a shared notebook is refused', async () => {
		const f = await start({ notes, folders: [...basic, { id: 's', parent_id: '', title: 'Shared', share_id: 'S' }] });
		const state = await f.send({ type: 'moveNote', noteId: 'n1', targetId: 's' });
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe(state.t.noticeShared);
	});

	test('an unknown note, an unknown target or the same notebook does nothing', async () => {
		const f = await start({ notes });
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'w' });
		await f.send({ type: 'moveNote', noteId: 'nope', targetId: 'p' });
		const state = await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'nope' });
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe(state.t.noticeInvalid);
	});
});

describe('filter (0.3)', () => {
	test('the panel sends the filter text; the state shows only matches and echoes the text', async () => {
		const f = await start();
		const state = await f.send({ type: 'filter', text: 'proj' });
		expect(ids(state)).toEqual(['w', 'w1']);
		expect(state.filter).toBe('proj');
		expect(ids(await f.send({ type: 'filter', text: '' }))).toEqual(['a', 'p', 'w']);
	});

	test('the filter does not change the saved expanded state', async () => {
		const f = await start();
		await f.send({ type: 'filter', text: 'proj' });
		expect(JSON.parse(f.settings[EXPANDED_SETTING])).toEqual([]);
	});

	test('overlong or non-text filters are cut or ignored', async () => {
		const f = await start();
		expect((await f.send({ type: 'filter', text: 'x'.repeat(500) })).filter.length).toBe(200);
		expect((await f.send({ type: 'filter', text: { evil: 1 } })).filter).toBe('');
	});
});

describe('tags (0.3)', () => {
	const notes = [{ id: 'n1', parent_id: 'w', title: 'Kick-off' }];
	const tags = [{ id: 't1', title: 'projekt/alpha', notes: ['n1'] }, { id: 't2', title: 'offen' }];

	test('a public switch, on by default; the section lists tags as a tree', async () => {
		const f = await start({ notes, tags });
		const all = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(all[SHOW_TAGS_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: true, public: true });
		const state = await f.send({ type: 'ready' });
		expect(state.sections.tags).toBe(true);
		expect(state.tagRows.map((r: any) => r.key)).toEqual(['tag:offen', 'tag:projekt']);
	});

	test('expanding a group and a tag shows its notes', async () => {
		const f = await start({ notes, tags });
		await f.send({ type: 'toggleExtra', key: 'tag:projekt' });
		const state = await f.send({ type: 'toggleExtra', key: 'tag:projekt/alpha' });
		expect(state.tagRows.map((r: any) => r.key)).toEqual(['tag:offen', 'tag:projekt', 'tag:projekt/alpha', 'tag:projekt/alpha>n1']);
	});

	test("clicking a tag opens it in Joplin's note list", async () => {
		const f = await start({ tags });
		await f.send({ type: 'openTag', id: 't2' });
		expect(f.calls.find(c => c.name === 'execute:openTag')?.args).toEqual(['t2']);
	});

	test('a closed section loads nothing', async () => {
		const f = await start({ notes, tags });
		const state = await f.send({ type: 'toggleExtra', key: 'section:tags' });
		expect(state.sections.tags).toBe(false);
		expect(state.tagRows).toEqual([]);
	});

	test('switched off: no tag section', async () => {
		const f = await start({ tags, values: { [SHOW_TAGS_SETTING]: false } });
		const state = await f.send({ type: 'ready' });
		expect(state.tagRows).toEqual([]);
		expect(state.sections.tags).toBe(false);
		expect(state.showTags).toBe(false);
	});
});

describe('virtual notebooks (0.3)', () => {
	const notes = [{ id: 'n1', parent_id: 'w', title: 'Kick-off' }, { id: 'n2', parent_id: 'p', title: 'Todo', is_todo: 1 }];
	const todos = { id: 'v1', title: `${STORE_TAG_PREFIX}v1`, search: { v: 1, name: 'Todos', query: 'type:todo' } };
	const add = (name: string, query: string) => ({ id: 'ok', formData: { search: { name, query } } });

	test('adding: stored as a hidden tag with the search as synced user data, then listed', async () => {
		const f = await start({ notes, dialogResults: [add('Offene Aufgaben', 'type:todo iscompleted:0')] });
		const state = await f.send({ type: 'addSearch' });
		expect(f.stored()).toEqual([{ id: expect.any(String), v: 1, name: 'Offene Aufgaben', query: 'type:todo iscompleted:0' }]);
		expect(state.searchRows.map((r: any) => [r.id, r.title])).toEqual([[f.stored()[0].id, 'Offene Aufgaben']]);
		// Tag titles must be unique; ours are long random ones that nobody types by hand.
		expect([...f.tags.values()][0].title).toMatch(new RegExp(`^${STORE_TAG_PREFIX.replace(/\./g, '\\.')}[a-z0-9]{12,}$`));
	});

	test('hidden tags are never shown as tags and cannot become virtual notebooks', async () => {
		const f = await start({ notes, tags: [todos, { id: 't1', title: 'offen', notes: ['n1'] }] });
		const state = await f.send({ type: 'ready' });
		expect(state.tagRows.map((r: any) => r.key)).toEqual(['tag:offen']);
		expect((await f.send({ type: 'searchFromTag', id: 'v1' })).notice).not.toBe('');
	});

	test('a virtual notebook added on another device shows up after the next refresh', async () => {
		const f = await start({ notes });
		await f.send({ type: 'ready' });
		f.externalTag('v9', `${STORE_TAG_PREFIX}v9`, { v: 1, name: 'Synced', query: 'tag:x' });
		await f.tick();
		expect(f.posted[f.posted.length - 1].state.searchRows.map((r: any) => r.title)).toEqual(['Synced']);
	});

	test('the user data is read again only when the tag changed', async () => {
		const f = await start({ notes, tags: [todos] });
		await f.send({ type: 'ready' });
		await f.tick();
		await f.tick();
		expect(f.userDataGets).toEqual(['v1']);
		f.externalSearch('v1', { v: 1, name: 'Renamed', query: 'type:todo' });
		await f.tick();
		expect(f.userDataGets).toEqual(['v1', 'v1']);
		expect(f.posted[f.posted.length - 1].state.searchRows.map((r: any) => r.title)).toEqual(['Renamed']);
	});

	test('a hidden tag with missing, broken or newer data is left out and left alone', async () => {
		const f = await start({ tags: [
			{ id: 'a', title: `${STORE_TAG_PREFIX}a` },
			{ id: 'b', title: `${STORE_TAG_PREFIX}b`, search: { v: 1, name: '', query: 'x' } },
			{ id: 'c', title: `${STORE_TAG_PREFIX}c`, search: 'nonsense' },
			{ id: 'd', title: `${STORE_TAG_PREFIX}d`, search: { v: 2, name: 'Future', query: 'x' } },
		] });
		const state = await f.send({ type: 'ready' });
		expect(state.searchRows).toEqual([]);
		expect(f.writes).toEqual([]);
	});

	test('the dialog escapes stored text', async () => {
		const f = await start({ dialogResults: [add('<img src=x onerror=alert(1)>', 'a"b'), { id: 'cancel' }] });
		await f.send({ type: 'addSearch' });
		await f.send({ type: 'editSearch', id: f.stored()[0].id });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml').map(c => c.args[1]).pop();
		expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
		expect(html).toContain('a&quot;b');
		expect(html).not.toContain('<img');
	});

	test('the dialog does not size itself to its content (Joplin measures too narrow and cuts the form)', async () => {
		const f = await start({ dialogResults: [{ id: 'cancel' }] });
		await f.send({ type: 'addSearch' });
		expect(f.calls.find(c => c.name === 'dialogs.setFitToContent')?.args).toEqual([SEARCH_DIALOG_ID, false]);
	});

	test('cancelled or empty: nothing is created', async () => {
		const f = await start({ dialogResults: [{ id: 'cancel' }, add(' ', 'x')] });
		await f.send({ type: 'addSearch' });
		const state = await f.send({ type: 'addSearch' });
		expect(f.tags.size).toBe(0);
		expect(f.writes).toEqual([]);
		expect(state.notice).toBe('');
	});

	test('if the data cannot be stored, the new tag is removed again', async () => {
		const f = await start({ dialogResults: [add('X', 'y')] });
		f.api.data.userDataSet = async () => { throw new Error('disk full'); };
		const state = await f.send({ type: 'addSearch' });
		expect(f.tags.size).toBe(0);
		expect(state.notice).toMatch(/disk full/);
	});

	test('expanding runs the search and lists the notes found', async () => {
		const f = await start({ notes, tags: [todos], searchResults: { 'type:todo': ['n2'] } });
		const state = await f.send({ type: 'toggleExtra', key: 'search:v1' });
		expect(f.searches).toContain('type:todo');
		expect(state.searchRows.map((r: any) => [r.key, r.kind])).toEqual([['search:v1', 'search'], ['search:v1>n2', 'note']]);
	});

	test('a collapsed virtual notebook does not search', async () => {
		const f = await start({ notes, tags: [todos] });
		await f.send({ type: 'ready' });
		expect(f.searches).toEqual([]);
	});

	test('editing changes name and query in place; deleting asks first and removes the tag', async () => {
		const f = await start({ answers: [1, 0], tags: [todos], dialogResults: [add('Tasks', 'type:todo iscompleted:0')] });
		await f.send({ type: 'editSearch', id: 'v1' });
		expect(f.stored()).toEqual([{ id: 'v1', v: 1, name: 'Tasks', query: 'type:todo iscompleted:0' }]);
		await f.send({ type: 'deleteSearch', id: 'v1' });
		expect(f.tags.has('v1')).toBe(true);
		await f.send({ type: 'deleteSearch', id: 'v1' });
		expect(f.tags.has('v1')).toBe(false);
	});

	test('a normal tag id is never edited or deleted as a virtual notebook', async () => {
		const f = await start({ tags: [{ id: 't1', title: 'offen' }], dialogResults: [add('X', 'y')] });
		expect((await f.send({ type: 'editSearch', id: 't1' })).notice).not.toBe('');
		expect((await f.send({ type: 'deleteSearch', id: 't1' })).notice).not.toBe('');
		expect(f.tags.has('t1')).toBe(true);
		expect(f.writes).toEqual([]);
	});

	test('a tag can become a virtual notebook: the dialog is filled with its query', async () => {
		const f = await start({ tags: [{ id: 't1', title: 'projekt alpha' }], dialogResults: [add('projekt alpha', 'tag:"projekt alpha"')] });
		await f.send({ type: 'searchFromTag', id: 't1' });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml').map(c => c.args[1]).pop();
		expect(html).toContain('tag:&quot;projekt alpha&quot;');
		expect(f.stored()[0].query).toBe('tag:"projekt alpha"');
	});

	test('at most 100', async () => {
		const many = Array.from({ length: 100 }, (_, i) => ({ id: `v${i}`, title: `${STORE_TAG_PREFIX}v${i}`, search: { v: 1, name: `S${i}`, query: 'x' } }));
		const f = await start({ tags: many, dialogResults: [add('One more', 'x')] });
		const state = await f.send({ type: 'addSearch' });
		expect(f.tags.size).toBe(100);
		expect(state.notice).not.toBe('');
	});

	test('removing the plugin data also removes the virtual notebooks', async () => {
		const f = await start({ answers: [0], tags: [todos, { id: 't1', title: 'offen' }] });
		await f.commands[REMOVE_DATA_COMMAND].execute();
		expect([...f.tags.keys()]).toEqual(['t1']);
	});
});

describe('combining notes by drag (0.3)', () => {
	const notes = [
		{ id: 'a', parent_id: 'w', title: 'Alpha', body: 'Text A ![](:/0123456789abcdef0123456789abcdef)' },
		{ id: 'b', parent_id: 'p', title: 'Beta', body: 'Text B' },
		{ id: 'h', parent_id: 'p', title: 'Html', body: '<p>x</p>', markup_language: 2 },
	];
	const tags = [{ id: 't1', title: 'eins', notes: ['a'] }, { id: 't2', title: 'zwei', notes: ['a', 'b'] }];
	const form = (title: string, trash = false) => ({ id: 'ok', formData: { combine: trash ? { title, trash: 'on' } : { title } } });
	const combined = (f: any) => [...f.notes.values()].find((n: any) => n.id.startsWith('new'));

	test('dropping a note on another asks; the new note goes into the target notebook with both texts and all tags', async () => {
		const f = await start({ notes, tags, dialogResults: [form('Beta + Alpha')] });
		const state = await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(f.calls.find(c => c.name === 'dialogs.create' || c.name === 'dialogs.open')?.args).toEqual([COMBINE_DIALOG_ID]);
		const note = combined(f);
		expect(note).toMatchObject({ parent_id: 'p', title: 'Beta + Alpha', body: '# Beta\n\nText B\n\n# Alpha\n\nText A ![](:/0123456789abcdef0123456789abcdef)\n' });
		expect([...f.tags.values()].filter((t: any) => t.notes.includes(note.id)).map((t: any) => t.id).sort()).toEqual(['t1', 't2']);
		expect(f.notes.get('a').deleted_time).toBe(0);
		expect(f.notes.get('b').deleted_time).toBe(0);
		expect(f.calls.find(c => c.name === 'execute:openNote')?.args).toEqual([note.id]);
		expect(state.notice).toBe('');
		expect(state.canUndo).toBe(true);
	});

	test('the dialog shows both titles escaped and proposes the target title', async () => {
		const f = await start({ notes: [{ id: 'x', parent_id: 'w', title: '<b>X</b>' }, { id: 'y', parent_id: 'w', title: 'Y "1"' }], dialogResults: [{ id: 'cancel' }] });
		await f.send({ type: 'combineNotes', sourceId: 'x', targetId: 'y' });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml').map(c => c.args[1]).pop();
		expect(html).toContain('&lt;b&gt;X&lt;/b&gt;');
		expect(html).toContain('value="Y &quot;1&quot;"');
		expect(html).not.toContain('<b>');
		expect(f.calls.find(c => c.name === 'dialogs.setFitToContent')?.args).toEqual([COMBINE_DIALOG_ID, false]);
	});

	test('the panel knows the open note (menu: combine with the open note)', async () => {
		const f = await start({ notes, selectedNote: 'b' });
		expect((await f.send({ type: 'ready' })).selectedNoteId).toBe('b');
	});

	test('cancelled: nothing is written', async () => {
		const f = await start({ notes, tags, dialogResults: [{ id: 'cancel' }] });
		await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(f.writes).toEqual([]);
	});

	test('an empty title falls back to the target title', async () => {
		const f = await start({ notes, dialogResults: [form('   ')] });
		await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(combined(f).title).toBe('Beta');
	});

	test('with the option, both originals go to the trash (not deleted for good)', async () => {
		const f = await start({ notes, dialogResults: [form('C', true)] });
		await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(f.notes.get('a').deleted_time).toBeGreaterThan(0);
		expect(f.notes.get('b').deleted_time).toBeGreaterThan(0);
		expect(f.writes.filter(w => w.name === 'del').every(w => !w.args[1]?.permanent)).toBe(true);
	});

	test('undo puts the combined note in the trash and restores trashed originals', async () => {
		const f = await start({ notes, dialogResults: [form('C', true)] });
		await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		const id = combined(f).id;
		const state = await f.send({ type: 'undo' });
		expect(f.notes.get(id).deleted_time).toBeGreaterThan(0);
		expect(f.notes.get('a').deleted_time).toBe(0);
		expect(f.notes.get('b').deleted_time).toBe(0);
		expect(f.calls.find(c => c.name === 'execute:restoreNote')?.args).toEqual([['a', 'b']]);
		expect(state.canUndo).toBe(false);
	});

	test('undo after the combined note was deleted elsewhere does nothing', async () => {
		const f = await start({ notes, dialogResults: [form('C')] });
		await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		combined(f).deleted_time = 99;
		const state = await f.send({ type: 'undo' });
		expect(state.notice).not.toBe('');
		expect(f.calls.find(c => c.name === 'execute:restoreNote')).toBeUndefined();
		expect(state.canUndo).toBe(false);
	});

	test('the same note, a missing note or an HTML note is refused without writing', async () => {
		const f = await start({ notes, dialogResults: [form('C'), form('C'), form('C')] });
		expect((await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'a' })).notice).toBe('');
		expect((await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'zz' })).notice).not.toBe('');
		expect((await f.send({ type: 'combineNotes', sourceId: 'h', targetId: 'b' })).notice).not.toBe('');
		expect(f.writes).toEqual([]);
		expect(f.calls.find(c => c.name === 'dialogs.open')).toBeUndefined();
	});

	test('creating fails (read-only notebook): a notice, the originals stay', async () => {
		const f = await start({ notes, failCreate: true, dialogResults: [form('C', true)] });
		const state = await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(state.notice).toMatch(/read-only/);
		expect(f.notes.get('a').deleted_time).toBe(0);
		expect(state.canUndo).toBe(false);
	});

	test('an original that cannot go to the trash is reported; undo restores only the trashed one', async () => {
		const f = await start({ notes, failTrash: 'a', dialogResults: [form('C', true)] });
		const state = await f.send({ type: 'combineNotes', sourceId: 'a', targetId: 'b' });
		expect(state.notice).toMatch(/read-only/);
		await f.send({ type: 'undo' });
		expect(f.calls.find(c => c.name === 'execute:restoreNote')?.args).toEqual([['b']]);
	});
});

describe('panel in the notDIRK style (0.3)', () => {
	test('style off: the panel keeps Joplin colours', async () => {
		const f = await start();
		expect((await f.send({ type: 'ready' })).panelVars).toBeNull();
	});

	test('style on: the panel gets the palette of the current variant', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		const state = await f.send({ type: 'ready' });
		expect(state.panelVars['--joplin-background-color']).toBe('#1A1A1A');
	});

	test('switching the style on is picked up by the next refresh', async () => {
		const f = await start();
		await f.send({ type: 'ready' });
		f.settings[THEME_SETTING] = true;
		await f.tick();
		expect(f.posted[f.posted.length - 1].state.panelVars).not.toBeNull();
	});
});

describe('panel instead of the sidebar', () => {
	const KEY = `plugin-view-${PLUGIN_ID}-${PANEL_ID}`;
	const layout = (order: string[], hidden: string[] = []) => ({ key: 'root', children: order.map(key => ({ key, visible: !hidden.includes(key) })) });
	const executed = (f: any) => f.calls.filter((c: any) => c.name.startsWith('execute:')).map((c: any) => c.name.slice(8));

	test('a public switch, off by default, and a command in the View menu', async () => {
		const f = await start();
		const registered = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(registered[SIDEBAR_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: false, public: true });
		expect(f.calls.filter(c => c.name === 'menuItems.create').map(c => [c.args[1], c.args[2]])).toContainEqual([SIDEBAR_COMMAND, MenuItemLocation.View]);
		expect(f.commands[SIDEBAR_COMMAND]).toBeDefined();
	});

	test('switching on hides the sidebar, shows the panel and offers the layout mode to move it left', async () => {
		const f = await start({ panelVisible: false, globals: { 'ui.layout': layout(['sideBar', 'noteList', 'editor', KEY]) }, answers: [0] });
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(f.settings[SIDEBAR_SETTING]).toBe(true);
		expect(executed(f)).toEqual(['toggleSideBar', 'toggleLayoutMoveMode']);
		expect(f.calls.find(c => c.name === 'execute:toggleLayoutMoveMode')?.args).toEqual([true]);
		expect(f.calls.find(c => c.name === 'panels.show')?.args).toEqual(['panel', true]);
		expect(f.calls.find(c => c.name === 'showMessageBox')?.args[0]).toMatch(/left/i);
	});

	test('the layout mode is not opened when the user cancels the hint', async () => {
		const f = await start({ globals: { 'ui.layout': layout(['sideBar', 'noteList', 'editor', KEY]) }, answers: [1] });
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(executed(f)).toEqual(['toggleSideBar']);
	});

	test('with the panel already on the left there is no hint', async () => {
		const f = await start({ globals: { 'ui.layout': layout([KEY, 'sideBar', 'noteList', 'editor']) } });
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(executed(f)).toEqual(['toggleSideBar']);
		expect(f.calls.find(c => c.name === 'showMessageBox')).toBeUndefined();
	});

	test('switching off brings the sidebar back', async () => {
		const f = await start({ values: { [SIDEBAR_SETTING]: true }, globals: { 'ui.layout': layout([KEY, 'sideBar', 'noteList', 'editor'], ['sideBar']) } });
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(f.settings[SIDEBAR_SETTING]).toBe(false);
		expect(executed(f)).toEqual(['toggleSideBar']);
	});

	test('the switch on the options page works too, and the change is applied once only', async () => {
		const f = await start({ globals: { 'ui.layout': layout([KEY, 'sideBar', 'noteList', 'editor']) } });
		await f.changeSetting(SIDEBAR_SETTING, true);
		await f.changeSetting(SIDEBAR_SETTING, true);
		expect(executed(f)).toEqual(['toggleSideBar']);
		await f.commands[SIDEBAR_COMMAND].execute();
		await f.changeSetting(SIDEBAR_SETTING, false);
		expect(executed(f)).toEqual(['toggleSideBar', 'toggleSideBar']);
	});

	test('the command and the change event that follows it toggle the sidebar once, even before Joplin saved the layout', async () => {
		const f = await start({ lateLayout: true, globals: { 'ui.layout': layout([KEY, 'sideBar', 'noteList', 'editor']) } });
		await f.commands[SIDEBAR_COMMAND].execute();
		await f.changeSetting(SIDEBAR_SETTING, true);
		expect(executed(f)).toEqual(['toggleSideBar']);
	});

	test('in sidebar mode the panel offers trash, new notebook and sync', async () => {
		const f = await start({ values: { [SIDEBAR_SETTING]: true } });
		const state = await f.send({ type: 'ready' });
		expect(state.sidebarMode).toBe(true);
		await f.send({ type: 'openTrash' });
		await f.send({ type: 'newFolder' });
		await f.send({ type: 'sync' });
		expect(executed(f)).toEqual(['openFolder', 'newFolder', 'synchronize']);
		expect(f.calls.find(c => c.name === 'execute:openFolder')?.args).toEqual([TRASH_FOLDER_ID]);
		expect(TRASH_FOLDER_ID).toBe('de1e7ede1e7ede1e7ede1e7ede1e7ede');
	});

	test('the panel is redrawn at once when the mode changes', async () => {
		const f = await start({ globals: { 'ui.layout': layout([KEY, 'sideBar', 'noteList', 'editor']) } });
		await f.send({ type: 'ready' });
		await f.tick();
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(f.posted[f.posted.length - 1]?.state.sidebarMode).toBe(true);
		await f.commands[SIDEBAR_COMMAND].execute();
		expect(f.posted[f.posted.length - 1]?.state.sidebarMode).toBe(false);
	});

	test('without sidebar mode the panel stays as it is', async () => {
		const f = await start();
		expect((await f.send({ type: 'ready' })).sidebarMode).toBe(false);
	});
});

describe('all notes (0.3.2)', () => {
	const many = Array.from({ length: 150 }, (_, i) => ({ id: `n${i}`, parent_id: i % 2 ? 'w' : 'p', title: `Note ${String(i).padStart(3, '0')}` }));

	test('closed by default: nothing is loaded', async () => {
		const f = await start({ notes: many });
		const state = await f.send({ type: 'ready' });
		expect(state.sections.all).toBe(false);
		expect(state.allRows).toEqual([]);
	});

	test('opened it lists 100 notes of every notebook, then 100 more on request', async () => {
		const f = await start({ notes: many, globals: { 'notes.sortOrder.field': 'title', 'notes.sortOrder.reverse': false } });
		let state = await f.send({ type: 'toggleExtra', key: 'section:all' });
		expect(state.sections.all).toBe(true);
		expect(state.allRows).toHaveLength(100);
		expect(state.allRows[0]).toMatchObject({ kind: 'note', id: 'n0', title: 'Note 000' });
		expect(state.allMore).toBe(true);
		state = await f.send({ type: 'moreAll' });
		expect(state.allRows).toHaveLength(150);
		expect(state.allMore).toBe(false);
	});

	test('a click on a note opens it', async () => {
		const f = await start({ notes: many });
		await f.send({ type: 'toggleExtra', key: 'section:all' });
		await f.send({ type: 'openNote', id: 'n7' });
		expect(f.calls.find(c => c.name === 'execute:openNote')?.args).toEqual(['n7']);
	});
});

describe('subpages (0.4)', () => {
	// Order of the note list: by title (sort field title, not reversed).
	const globals = { 'notes.sortOrder.field': 'title', 'notes.sortOrder.reverse': false };
	const notes = [
		{ id: 'n1', parent_id: 'w', title: 'A plan' },
		{ id: 'n2', parent_id: 'w', title: 'B budget' },
		{ id: 'n3', parent_id: 'w', title: 'C contacts' },
		{ id: 'n4', parent_id: 'p', title: 'D dentist' },
	];
	const noteRows = (state: any) => state.rows.filter((r: any) => r.kind === 'note').map((r: any) => [r.id, r.depth]);
	const begin = async (opts: FakeOpts = {}) => {
		const f = await start({ notes, globals, confirm: false, ...opts });
		await f.send({ type: 'toggle', id: 'w' });
		return f;
	};

	test('the switch is public and on by default; the state tells the panel', async () => {
		const f = await begin();
		const registered = Object.assign({}, ...f.calls.filter(c => c.name === 'registerSettings').map(c => c.args[0]));
		expect(registered[SUBPAGES_SETTING]).toMatchObject({ value: true, public: true, type: SettingItemType.Bool });
		expect((await f.send({ type: 'ready' })).subpages).toBe(true);
	});

	test('Tab makes a note a subpage of the note above it; stored at the notebook; the parent opens', async () => {
		const f = await begin();
		const state = await f.send({ type: 'indent', id: 'n2' });
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1' } });
		expect(noteRows(state)).toEqual([['n1', 1], ['n2', 2], ['n3', 1]]);
		expect(f.writes.some(w => w.name === 'put' && w.args[0][0] === 'notes')).toBe(false);
	});

	test('Shift+Tab moves it back up; the last entry deletes the key', async () => {
		const f = await begin();
		await f.send({ type: 'indent', id: 'n2' });
		const state = await f.send({ type: 'outdent', id: 'n2' });
		expect(f.hier('w')).toBeUndefined();
		expect(f.writes[f.writes.length - 1]).toEqual({ name: 'delete', args: ['w', 'h'] });
		expect(noteRows(state)).toEqual([['n1', 1], ['n2', 1], ['n3', 1]]);
	});

	test('"insert as subpage" from a drop, in the same notebook; loops are refused', async () => {
		const f = await begin();
		await f.send({ type: 'subpage', childId: 'n3', parentId: 'n2' });
		await f.send({ type: 'subpage', childId: 'n2', parentId: 'n1' });
		expect(f.hier('w')).toEqual({ v: 1, p: { n3: 'n2', n2: 'n1' } });
		const writes = f.writes.length;
		const state = await f.send({ type: 'subpage', childId: 'n1', parentId: 'n3' });
		expect(state.notice).toBe(state.t.noticeInvalid);
		expect(f.writes.length).toBe(writes);
	});

	test('every step can be undone; a step changed meanwhile by a sync is not', async () => {
		const f = await begin();
		await f.send({ type: 'indent', id: 'n2' });
		await f.send({ type: 'undo' });
		expect(f.hier('w')).toBeUndefined();
		await f.send({ type: 'indent', id: 'n2' });
		f.externalHier('w', { v: 1, p: { n3: 'n1' } });
		const stale = await f.send({ type: 'undo' });
		expect(stale.notice).toBe(stale.t.undoStale);
		expect(f.hier('w')).toEqual({ v: 1, p: { n3: 'n1' } });
	});

	test('a newer format at the notebook stays read-only', async () => {
		const f = await begin();
		f.externalHier('w', { v: 2, p: { n2: 'n1' } });
		const state = await f.send({ type: 'indent', id: 'n3' });
		expect(state.notice).toBe(state.t.noticeReadonly);
		expect(f.hier('w')).toEqual({ v: 2, p: { n2: 'n1' } });
	});

	test('new subpage: a new note in the same notebook below the note, opened; undo puts it in the trash', async () => {
		const f = await begin();
		const state = await f.send({ type: 'newSubpage', id: 'n1' });
		const created = [...f.notes.values()].find(n => n.id.startsWith('new'));
		expect(created).toMatchObject({ parent_id: 'w' });
		expect(f.hier('w')).toEqual({ v: 1, p: { [created.id]: 'n1' } });
		expect(f.calls.some(c => c.name === 'execute:openNote' && c.args[0] === created.id)).toBe(true);
		expect(state.rows.find((r: any) => r.id === created.id)?.depth).toBe(2);
		await f.send({ type: 'undo' });
		expect(f.notes.get(created.id).deleted_time).toBeGreaterThan(0);
		expect(f.hier('w')).toBeUndefined();
	});

	test('a note moved in the panel takes its subpages along; the question says so; undo brings all back', async () => {
		const f = await begin({ confirm: true, answers: [0] });
		f.externalHier('w', { v: 1, p: { n2: 'n1', n3: 'n2' } });
		f.externalHier('p', { v: 1, p: { x: 'y' } });
		await f.send({ type: 'moveNote', noteId: 'n1', targetId: 'p' });
		const question = f.calls.find(c => c.name === 'showMessageBox')?.args[0];
		expect(question).toMatch(/A plan/);
		expect(question).toMatch(/Private/);
		expect(question).toMatch(/\b2\b/);
		expect(['n1', 'n2', 'n3'].map(id => f.notes.get(id).parent_id)).toEqual(['p', 'p', 'p']);
		expect(f.hier('w')).toBeUndefined();
		expect(f.hier('p')).toEqual({ v: 1, p: { n2: 'n1', n3: 'n2' } });
		await f.send({ type: 'undo' });
		expect(['n1', 'n2', 'n3'].map(id => f.notes.get(id).parent_id)).toEqual(['w', 'w', 'w']);
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1', n3: 'n2' } });
		// Undo restores exactly what was there, the stale entry included.
		expect(f.hier('p')).toEqual({ v: 1, p: { x: 'y' } });
	});

	test('a subpage of a note in another notebook moves there with its own subpages', async () => {
		const f = await begin();
		f.externalHier('w', { v: 1, p: { n3: 'n2' } });
		await f.send({ type: 'subpage', childId: 'n2', parentId: 'n4' });
		expect(f.notes.get('n2').parent_id).toBe('p');
		expect(f.notes.get('n3').parent_id).toBe('p');
		expect(f.hier('p')).toEqual({ v: 1, p: { n3: 'n2', n2: 'n4' } });
		expect(f.hier('w')).toBeUndefined();
	});

	test('a parent in the trash: subpages move up, and its entry is kept for when it comes back', async () => {
		const f = await begin();
		await f.send({ type: 'subpage', childId: 'n2', parentId: 'n1' });
		f.notes.get('n1').deleted_time = 5;
		const state = await f.send({ type: 'indent', id: 'n3' });
		expect(noteRows(state)).toEqual([['n2', 1], ['n3', 2]]);
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1', n3: 'n2' } });
	});

	test('entries of notes moved away in Joplin itself are dropped on the next write', async () => {
		const f = await begin();
		await f.send({ type: 'subpage', childId: 'n2', parentId: 'n1' });
		f.notes.get('n1').parent_id = 'a';
		const state = await f.send({ type: 'indent', id: 'n3' });
		expect(f.hier('w')).toEqual({ v: 1, p: { n3: 'n2' } });
		expect(noteRows(state)).toEqual([['n2', 1], ['n3', 2]]);
	});

	test('switched off: notes are flat and the hierarchy is not changed', async () => {
		const f = await begin({ values: { [SUBPAGES_SETTING]: false } });
		f.externalHier('w', { v: 1, p: { n2: 'n1' } });
		const state = await f.send({ type: 'indent', id: 'n3' });
		expect(state.subpages).toBe(false);
		expect(noteRows(state)).toEqual([['n1', 1], ['n2', 1], ['n3', 1]]);
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1' } });
	});

	test('tags, virtual notebooks and all notes show the notes above a subpage as its path', async () => {
		const f = await begin({ tags: [{ id: 'tg', title: 'open', notes: ['n3'] }], searchResults: { 'contacts': ['n3'] } });
		f.externalHier('w', { v: 1, p: { n2: 'n1', n3: 'n2' } });
		await f.send({ type: 'toggleExtra', key: 'tag:open' });
		await f.send({ type: 'toggleExtra', key: 'section:all' });
		const state = await f.send({ type: 'ready' });
		const path = (rows: any[]) => rows.find((r: any) => r.kind === 'note' && r.id === 'n3')?.path;
		expect(path(state.tagRows)).toBe('A plan › B budget');
		expect(path(state.allRows)).toBe('A plan › B budget');
		expect(state.allRows.find((r: any) => r.id === 'n1').path).toBeUndefined();
	});

	test('switched off: no path', async () => {
		const f = await begin({ tags: [{ id: 'tg', title: 'open', notes: ['n3'] }], values: { [SUBPAGES_SETTING]: false } });
		f.externalHier('w', { v: 1, p: { n2: 'n1', n3: 'n2' } });
		const state = await f.send({ type: 'toggleExtra', key: 'tag:open' });
		expect(state.tagRows.find((r: any) => r.id === 'n3')?.path).toBeUndefined();
	});

	test('"Make subpage of…" offers the other notes of the notebook, not the note itself nor its subpages', async () => {
		const f = await begin({ dialogResults: [{ id: 'ok', formData: { subpageOf: { parent: 'n3' } } }] });
		f.externalHier('w', { v: 1, p: { n2: 'n1' } });
		await f.send({ type: 'subpageOf', id: 'n1' });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml' && c.args[0] === SUBPAGE_DIALOG_ID).pop()?.args[1] as string;
		const values = [...html.matchAll(/<option value="([^"]*)"/g)].map(m => m[1]);
		expect(values).toEqual(['', 'n3']);
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1', n1: 'n3' } });
	});

	test('"Make subpage of…": the empty choice puts the note on the top level; cancel changes nothing', async () => {
		const f = await begin({ dialogResults: [{ id: 'cancel' }, { id: 'ok', formData: { subpageOf: { parent: '' } } }] });
		f.externalHier('w', { v: 1, p: { n2: 'n1' } });
		await f.send({ type: 'subpageOf', id: 'n2' });
		expect(f.hier('w')).toEqual({ v: 1, p: { n2: 'n1' } });
		await f.send({ type: 'subpageOf', id: 'n2' });
		expect(f.hier('w')).toBeUndefined();
	});

	test('"Make subpage of…": titles are escaped', async () => {
		const f = await begin({ notes: [...notes, { id: 'n9', parent_id: 'w', title: '<b>x</b>' }] });
		await f.send({ type: 'subpageOf', id: 'n1' });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml' && c.args[0] === SUBPAGE_DIALOG_ID).pop()?.args[1] as string;
		expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
		expect(html).not.toContain('<b>x');
	});

	test('"remove plugin data" removes the hierarchy too', async () => {
		const f = await begin();
		await f.send({ type: 'indent', id: 'n2' });
		await f.commands['notebookMultitool.removeData'].execute();
		expect(f.hier('w')).toBeUndefined();
	});

	test('without the user_data field the hierarchy is read through userDataGet', async () => {
		const f = await begin({ noUserDataField: true });
		f.externalHier('w', { v: 1, p: { n2: 'n1' } });
		await f.send({ type: 'toggle', id: 'n1' });
		expect(noteRows(await f.send({ type: 'ready' }))).toEqual([['n1', 1], ['n2', 2], ['n3', 1]]);
	});
});
