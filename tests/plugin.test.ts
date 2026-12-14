import { setupPlugin, PLUGIN_ID, PANEL_ID, TOGGLE_COMMAND, UNDO_COMMAND, REMOVE_DATA_COMMAND, CONFIRM_SETTING, EXPANDED_SETTING, TREE_SETTING, TIMESTAMP_SETTING, SHOW_NOTES_SETTING, SHOW_TAGS_SETTING, SEARCHES_SETTING, SEARCH_DIALOG_ID } from '../src/plugin';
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
	notes?: { id: string; parent_id: string; title: string; is_todo?: number; deleted_time?: number }[];
	selectedNote?: string;
	/** Joplin's global settings, e.g. the note sort order. */
	globals?: Record<string, any>;
	tags?: { id: string; title: string; notes?: string[] }[];
	/** Query -> note ids returned by the search API. */
	searchResults?: Record<string, string[]>;
	/** What the dialog returns, in order. */
	dialogResults?: any[];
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
	let selected = opts.selected ?? '';
	let selectedNote = opts.selectedNote ?? '';
	const notes = new Map<string, any>((opts.notes ?? []).map(n => [n.id, { is_todo: 0, todo_completed: 0, deleted_time: 0, user_updated_time: 1, ...n }]));
	const noteGets: string[] = [];
	const tagList = opts.tags ?? [];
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
			onChange: async () => undefined,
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
					const items = [...notes.values()].filter(n => n.parent_id === path[1]).map(n => {
						const item: any = {};
						for (const field of query?.fields ?? Object.keys(n)) item[field] = n[field];
						return item;
					});
					return { items, has_more: false };
				}
				if (path.length === 1 && path[0] === 'tags') return { items: tagList.map(t => ({ id: t.id, title: t.title })), has_more: false };
				if (path.length === 3 && path[0] === 'tags') {
					const tag = tagList.find(t => t.id === path[1]);
					return { items: (tag?.notes ?? []).map(id => pick(notes.get(id), query?.fields)), has_more: false };
				}
				if (path.length === 1 && path[0] === 'search') {
					searches.push(query.query);
					return { items: (opts.searchResults?.[query.query] ?? []).map(id => pick(notes.get(id), query?.fields)), has_more: false };
				}
				if (path.length === 2 && path[0] === 'notes') {
					const n = notes.get(path[1]);
					if (!n) throw new Error('Not Found');
					return { id: n.id, title: n.title, parent_id: n.parent_id };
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
			put: async (path: string[], _q: any, body: any) => {
				writes.push({ name: 'put', args: [path, body] });
				if (path[0] === 'notes') { Object.assign(notes.get(path[1]), body); return; }
				const f = folders.get(path[1]);
				Object.assign(f, body);
				f.updated_time = ++clock;
			},
			userDataGet: async (type: ModelType, id: string, key: string) => {
				expect(type).toBe(ModelType.Folder);
				const ud = folders.get(id).user_data;
				return ud ? JSON.parse(ud)[PLUGIN_ID]?.[key]?.v : undefined;
			},
			userDataSet: async (type: ModelType, id: string, key: string, value: any) => {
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
				visible: async () => true,
				show: record('panels.show'),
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
		api, deps, calls, writes, commands, posted, settings, meta, folders, notes, noteGets, searches,
		send: (msg: any) => onMessage.panel(msg),
		sync: () => (onSync as any)(),
		tick: () => (tick as any)(),
		externalChange: (id: string, change: any) => { Object.assign(folders.get(id), change); folders.get(id).updated_time = ++clock; },
		externalMeta: (id: string, value: any) => store(id, 'm', value),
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
	const stored = (f: any) => JSON.parse(f.settings[SEARCHES_SETTING]);

	test('adding: the dialog asks for name and query; the new one is saved and listed', async () => {
		const f = await start({ notes, dialogResults: [{ id: 'ok', formData: { search: { name: 'Offene Aufgaben', query: 'type:todo iscompleted:0' } } }] });
		const state = await f.send({ type: 'addSearch' });
		expect(stored(f)).toEqual([expect.objectContaining({ name: 'Offene Aufgaben', query: 'type:todo iscompleted:0' })]);
		expect(state.searchRows.map((r: any) => r.title)).toEqual(['Offene Aufgaben']);
	});

	test('the dialog escapes stored text', async () => {
		const f = await start({ dialogResults: [{ id: 'ok', formData: { search: { name: '<img src=x onerror=alert(1)>', query: 'a"b' } } }, { id: 'cancel' }] });
		await f.send({ type: 'addSearch' });
		await f.send({ type: 'editSearch', id: stored(f)[0].id });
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

	test('cancelled or empty: nothing is saved', async () => {
		const f = await start({ dialogResults: [{ id: 'cancel' }, { id: 'ok', formData: { search: { name: ' ', query: 'x' } } }] });
		await f.send({ type: 'addSearch' });
		const state = await f.send({ type: 'addSearch' });
		expect(f.settings[SEARCHES_SETTING] ?? '[]').toBe('[]');
		expect(state.notice).toBe('');
	});

	test('expanding runs the search and lists the notes found', async () => {
		const f = await start({ notes, searchResults: { 'type:todo': ['n2'] }, values: { [SEARCHES_SETTING]: JSON.stringify([{ id: 's1', name: 'Todos', query: 'type:todo' }]) } });
		const state = await f.send({ type: 'toggleExtra', key: 'search:s1' });
		expect(f.searches).toContain('type:todo');
		expect(state.searchRows.map((r: any) => [r.key, r.kind])).toEqual([['search:s1', 'search'], ['search:s1>n2', 'note']]);
	});

	test('a collapsed virtual notebook does not search', async () => {
		const f = await start({ notes, values: { [SEARCHES_SETTING]: JSON.stringify([{ id: 's1', name: 'Todos', query: 'type:todo' }]) } });
		await f.send({ type: 'ready' });
		expect(f.searches).toEqual([]);
	});

	test('editing changes name and query; deleting asks first', async () => {
		const f = await start({
			answers: [1, 0],
			values: { [SEARCHES_SETTING]: JSON.stringify([{ id: 's1', name: 'Todos', query: 'type:todo' }]) },
			dialogResults: [{ id: 'ok', formData: { search: { name: 'Tasks', query: 'type:todo iscompleted:0' } } }],
		});
		await f.send({ type: 'editSearch', id: 's1' });
		expect(stored(f)).toEqual([{ id: 's1', name: 'Tasks', query: 'type:todo iscompleted:0' }]);
		await f.send({ type: 'deleteSearch', id: 's1' });
		expect(stored(f).length).toBe(1);
		await f.send({ type: 'deleteSearch', id: 's1' });
		expect(stored(f)).toEqual([]);
	});

	test('a tag can become a virtual notebook: the dialog is filled with its query', async () => {
		const f = await start({ tags: [{ id: 't1', title: 'projekt alpha' }], dialogResults: [{ id: 'ok', formData: { search: { name: 'projekt alpha', query: 'tag:"projekt alpha"' } } }] });
		await f.send({ type: 'searchFromTag', id: 't1' });
		const html = f.calls.filter(c => c.name === 'dialogs.setHtml').map(c => c.args[1]).pop();
		expect(html).toContain('tag:&quot;projekt alpha&quot;');
		expect(stored(f)[0].query).toBe('tag:"projekt alpha"');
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
