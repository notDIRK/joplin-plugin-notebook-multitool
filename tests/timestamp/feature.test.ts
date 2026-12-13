import {
	setupTimestamp, COMMAND_NAME, EDIT_COMMAND, RESET_COMMAND, ACCELERATOR,
	TEMPLATE_SETTING, USER_SETTING, dialogHtml,
} from '../../src/timestamp/feature';
import { DEFAULT_TEMPLATE } from '../../src/timestamp/stamp';
import { messagesFor } from '../../src/timestamp/messages';

const SECTION = 'notebookMultitool';
const setupPlugin = (api: any, d: any) => setupTimestamp(api, SECTION, d);
import { MenuItemLocation, SettingItemType, ToolbarButtonLocation } from 'api/types';

interface FakeOpts {
	locale?: string;
	values?: Record<string, string>;
	menuThrows?: boolean;
	note?: { id?: string; title: string; parent_id: string } | null;
	folders?: Record<string, string | { title: string; parent_id: string }>;
	dialogResults?: { id: string; formData?: any }[];
	/** Every notebook has a new parent: a chain without end. */
	endlessFolders?: boolean;
}

// Minimal fake of the parts of the Joplin plugin API the plugin uses.
function fakeJoplin(opts: FakeOpts = {}) {
	const calls: { name: string; args: any[] }[] = [];
	const commands: Record<string, any> = {};
	const values: Record<string, string> = { [TEMPLATE_SETTING]: DEFAULT_TEMPLATE, [USER_SETTING]: '', ...opts.values };
	const dialogResults = [...(opts.dialogResults ?? [])];
	const html: string[] = [];
	let messageHandler: ((msg: any) => any) | null = null;
	const record = (name: string) => async (...args: any[]) => { calls.push({ name, args }); };
	const api = {
		settings: {
			registerSection: record('registerSection'),
			registerSettings: record('registerSettings'),
			value: async (key: string) => values[key],
			setValue: async (key: string, value: string) => { values[key] = value; calls.push({ name: 'setValue', args: [key, value] }); },
			globalValue: async (key: string) => (key === 'locale' ? opts.locale ?? 'en_GB' : undefined),
		},
		commands: {
			register: async (cmd: any) => { commands[cmd.name] = cmd; },
			execute: record('execute'),
		},
		workspace: {
			selectedNote: async () => (opts.note === undefined ? { title: 'Meeting', parent_id: 'f1' } : opts.note),
		},
		data: {
			get: async (path: string[]) => {
				if (opts.endlessFolders) return { title: 'x', parent_id: path[1] + '+' };
				const entry = (opts.folders ?? { f1: 'Work' })[path[1]];
				if (path[0] !== 'folders' || entry === undefined) throw new Error('not found');
				return typeof entry === 'string' ? { title: entry, parent_id: '' } : entry;
			},
		},
		views: {
			toolbarButtons: { create: record('toolbarButtons.create') },
			menuItems: {
				create: async (...args: any[]) => {
					if (opts.menuThrows) throw new Error('menus are not supported on this platform');
					calls.push({ name: 'menuItems.create', args });
				},
			},
			dialogs: {
				create: async (id: string) => id,
				setHtml: async (_h: string, s: string) => { html.push(s); return s; },
				addScript: record('dialogs.addScript'),
				setButtons: async (_h: string, b: any) => b,
				setFitToContent: async (_h: string, v: boolean) => { calls.push({ name: 'dialogs.setFitToContent', args: [v] }); return v; },
				open: async () => dialogResults.shift() ?? { id: 'cancel' },
				showToast: record('dialogs.showToast'),
			},
			panels: {
				onMessage: async (_h: string, cb: any) => { messageHandler = cb; },
			},
		},
	};
	return { api, calls, commands, values, html, send: (msg: any) => messageHandler?.(msg) };
}

const fixedNow = () => new Date('2026-12-11T13:35:07Z'); // 14:35:07 in Europe/Berlin
const deps = { now: fixedNow, osUser: () => 'dwolbeck', osHost: () => 'laptop' };
const inserted = (f: ReturnType<typeof fakeJoplin>) => f.calls.filter(c => c.name === 'execute').map(c => c.args);

describe('setupTimestamp: commands, button, menus', () => {
	test('registers the insert command with a localized label and an icon', async () => {
		const f = fakeJoplin({ locale: 'de_DE' });
		await setupPlugin(f.api as any, deps);
		expect(COMMAND_NAME).toBe('notebookMultitool.insertTimestamp');
		expect(f.commands[COMMAND_NAME].label).toBe('Zeitstempel einfügen');
		expect(f.commands[COMMAND_NAME].iconName).toMatch(/\S/);
	});

	test('adds a button to the editor toolbar', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		const call = f.calls.find(c => c.name === 'toolbarButtons.create');
		expect(call?.args.slice(1)).toEqual([COMMAND_NAME, ToolbarButtonLocation.EditorToolbar]);
	});

	test('adds an Edit menu item with the shortcut Ctrl+Alt+D', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		expect(ACCELERATOR).toBe('Ctrl+Alt+D');
		const call = f.calls.find(c => c.name === 'menuItems.create' && c.args[1] === COMMAND_NAME);
		expect(call?.args.slice(1)).toEqual([COMMAND_NAME, MenuItemLocation.Edit, { accelerator: ACCELERATOR }]);
	});

	test('adds "edit template" and "reset template" to the Tools menu', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		const tools = f.calls.filter(c => c.name === 'menuItems.create' && c.args[2] === MenuItemLocation.Tools).map(c => c.args[1]);
		expect(tools).toEqual([EDIT_COMMAND, RESET_COMMAND]);
	});

	test('if menus are unsupported (e.g. mobile), commands and toolbar button still work', async () => {
		const f = fakeJoplin({ menuThrows: true });
		await expect(setupPlugin(f.api as any, deps)).resolves.toBeUndefined();
		expect(Object.keys(f.commands).sort()).toEqual([COMMAND_NAME, EDIT_COMMAND, RESET_COMMAND].sort());
		expect(f.calls.some(c => c.name === 'toolbarButtons.create')).toBe(true);
	});
});

describe('setupTimestamp: settings', () => {
	test('a public template setting with the default *** {YYYY-MM-DD HH:mm:ss} ***', async () => {
		const f = fakeJoplin({ locale: 'en_US' });
		await setupPlugin(f.api as any, deps);
		const settings = f.calls.find(c => c.name === 'registerSettings')?.args[0];
		expect(settings[TEMPLATE_SETTING]).toMatchObject({
			value: '*** {YYYY-MM-DD HH:mm:ss} ***', type: SettingItemType.String, public: true, section: SECTION,
		});
		expect(settings[USER_SETTING]).toMatchObject({ value: '', type: SettingItemType.String, public: true, section: SECTION });
	});




});

describe('insert command', () => {
	test('inserts the default stamp at the cursor via insertText', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '*** 2026-12-11 14:35:07 ***']]);
	});

	test('uses the template as it is at the time of the click', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		f.values[TEMPLATE_SETTING] = '{YYYYMMDD}';
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '20261211']]);
	});

	test('an empty template falls back to the default', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '*** 2026-12-11 14:35:07 ***']]);
	});

	test('{user} is the name from the settings, else the login name of the computer', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '{user}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		f.values[USER_SETTING] = 'Dirk';
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'dwolbeck'], ['insertText', 'Dirk']]);
	});

	test('{user} is empty if there is no name and no login name (e.g. mobile)', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '[{user}]' } });
		await setupPlugin(f.api as any, { now: fixedNow, osUser: () => { throw new Error('no os module'); } });
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '[]']]);
	});

	test('{note} and {notebook} are the title of the current note and its notebook', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '{notebook}/{note}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'Work/Meeting']]);
	});

	test('{noteid}, {notebookid} and {notelink} come from the current note', async () => {
		const f = fakeJoplin({
			note: { id: 'n1', title: 'Meeting', parent_id: 'f1' },
			values: { [TEMPLATE_SETTING]: '{noteid} {notebookid} {notelink}' },
		});
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'n1 f1 [Meeting](:/n1)']]);
	});

	test('{path} is the notebook path from the top level, {notebook} its last part', async () => {
		const f = fakeJoplin({
			folders: { f1: { title: 'Projects', parent_id: 'f0' }, f0: { title: 'Work', parent_id: '' } },
			values: { [TEMPLATE_SETTING]: '{notebook}|{path}' },
		});
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'Projects|Work / Projects']]);
	});

	test('{path} stops at a notebook loop instead of hanging', async () => {
		const f = fakeJoplin({
			folders: { f1: { title: 'A', parent_id: 'f2' }, f2: { title: 'B', parent_id: 'f1' } },
			values: { [TEMPLATE_SETTING]: '{path}' },
		});
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'B / A']]);
	});

	test('{path} follows at most 32 levels, even if every parent is new', async () => {
		const f = fakeJoplin({ endlessFolders: true, values: { [TEMPLATE_SETTING]: '{path}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)[0][1].split(' / ')).toHaveLength(32);
	});

	test('a missing parent notebook ends {path} but keeps {notebook}', async () => {
		const f = fakeJoplin({
			folders: { f1: { title: 'Projects', parent_id: 'gone' } },
			values: { [TEMPLATE_SETTING]: '{notebook}|{path}' },
		});
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'Projects|Projects']]);
	});

	test('{tz} is the time zone and {host} the computer name', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '{tz} {host}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'Europe/Berlin laptop']]);
	});

	test('{host} is empty where the computer name is not available (mobile)', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: '[{host}]' } });
		await setupPlugin(f.api as any, { ...deps, osHost: () => { throw new Error('no os module'); } });
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '[]']]);
	});

	test('without a selected note, {note} and {notebook} are empty', async () => {
		const f = fakeJoplin({ note: null, values: { [TEMPLATE_SETTING]: '[{notebook}/{note}/{noteid}/{notebookid}/{notelink}/{path}]' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', '[/////]']]);
	});

	test('month names follow the Joplin language', async () => {
		const f = fakeJoplin({ locale: 'de_DE', values: { [TEMPLATE_SETTING]: '{MMMM}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[COMMAND_NAME].execute();
		expect(inserted(f)).toEqual([['insertText', 'Dezember']]);
	});
});

describe('reset command', () => {
	test('sets the template back to the default and confirms it', async () => {
		const f = fakeJoplin({ values: { [TEMPLATE_SETTING]: 'Mine {HH}' } });
		await setupPlugin(f.api as any, deps);
		await f.commands[RESET_COMMAND].execute();
		expect(f.values[TEMPLATE_SETTING]).toBe(DEFAULT_TEMPLATE);
		expect(f.calls.some(c => c.name === 'dialogs.showToast')).toBe(true);
	});
});

describe('edit dialog', () => {
	const form = (template: string) => ({ stamp: { template } });

	test('OK saves the entered template', async () => {
		const f = fakeJoplin({ dialogResults: [{ id: 'ok', formData: form('Neu {HH:mm}') }] });
		await setupPlugin(f.api as any, deps);
		await f.commands[EDIT_COMMAND].execute();
		expect(f.values[TEMPLATE_SETTING]).toBe('Neu {HH:mm}');
	});

	test('Cancel saves nothing', async () => {
		const f = fakeJoplin({ dialogResults: [{ id: 'cancel', formData: form('Neu') }] });
		await setupPlugin(f.api as any, deps);
		await f.commands[EDIT_COMMAND].execute();
		expect(f.values[TEMPLATE_SETTING]).toBe(DEFAULT_TEMPLATE);
	});

	test('Reset shows the default in the dialog again; saved only with OK', async () => {
		const f = fakeJoplin({
			values: { [TEMPLATE_SETTING]: 'Mine' },
			dialogResults: [{ id: 'reset', formData: form('Mine') }, { id: 'ok', formData: form(DEFAULT_TEMPLATE) }],
		});
		await setupPlugin(f.api as any, deps);
		await f.commands[EDIT_COMMAND].execute();
		expect(f.html[0]).toContain('value="Mine"');
		expect(f.html[1]).toContain('value="*** {YYYY-MM-DD HH:mm:ss} ***"');
		expect(f.values[TEMPLATE_SETTING]).toBe(DEFAULT_TEMPLATE);
	});

	test('the dialog has a fixed size and scrolls inside, so the buttons stay reachable', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		expect(f.calls.find(c => c.name === 'dialogs.setFitToContent')?.args).toEqual([false]);
	});

	test('the dialog loads its preview script', async () => {
		const f = fakeJoplin({ dialogResults: [{ id: 'cancel' }] });
		await setupPlugin(f.api as any, deps);
		await f.commands[EDIT_COMMAND].execute();
		const scripts = f.calls.filter(c => c.name === 'dialogs.addScript').map(c => c.args[1]);
		expect(scripts).toContain('./webview/timestamp-dialog.js');
		expect(scripts).toContain('./webview/timestamp-dialog.css');
	});

	test('the preview answers with the stamp the template would insert now', async () => {
		const f = fakeJoplin();
		await setupPlugin(f.api as any, deps);
		expect(await f.send({ type: 'preview', template: '{user}: {HH:mm}{br}x' })).toBe('dwolbeck: 14:35\nx');
	});
});

describe('dialogHtml', () => {
	const t = messagesFor('en');

	test('escapes the template so it cannot break out of the input field', () => {
		const html = dialogHtml('"><script>alert(1)</script> & {HH}', 'preview', t);
		expect(html).not.toContain('<script>alert');
		expect(html).toContain('value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; {HH}"');
	});

	test('escapes the preview text', () => {
		expect(dialogHtml('x', '<b>', t)).toContain('&lt;b&gt;');
	});

	test('lists every placeholder in the help', () => {
		const html = dialogHtml('x', 'y', t);
		for (const p of ['{user}', '{note}', '{notebook}', '{iso}', '{unix}', '{br}', '{b}', '{i}', 'YYYY', 'MMMM', 'dddd', 'WW', 'Z']) {
			expect(html).toContain(p);
		}
	});
});
