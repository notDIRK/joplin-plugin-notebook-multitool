import { setupTheme, THEME_SETTING, ACCENT_SETTING, TOGGLE_STYLE_COMMAND } from '../../src/theme/feature';
import { messagesFor } from '../../src/messages';
import { PLUGIN_ID } from '../../src/load';
import { COLORS } from '../../src/meta';
import { MenuItemLocation, SettingItemType } from 'api/types';

interface Opts { values?: Record<string, any>; dark?: boolean; note?: { parent_id: string } | null; failWrite?: boolean }

function fake(opts: Opts = {}) {
	const values: Record<string, any> = { [THEME_SETTING]: false, [ACCENT_SETTING]: true, ...opts.values };
	const files: Record<string, string> = {};
	const loaded: { kind: string; path: string; content: string }[] = [];
	const calls: { name: string; args: any[] }[] = [];
	const commands: Record<string, any> = {};
	let dark = opts.dark ?? true;
	let note = opts.note === undefined ? { parent_id: 'w1' } : opts.note;
	let onChange: ((e: any) => Promise<void>) | null = null;
	let onSelect: (() => Promise<void>) | null = null;
	let tick: (() => Promise<void>) | null = null;
	const ud = (color: string) => JSON.stringify({ [PLUGIN_ID]: { m: { v: { v: 1, c: color }, t: 1 } } });
	const folders = [
		{ id: 'w', parent_id: '', title: 'Work', user_data: ud('red') },
		{ id: 'w1', parent_id: 'w', title: 'Projects', user_data: '' },
		{ id: 'p', parent_id: '', title: 'Private', user_data: '' },
	];
	const api = {
		settings: {
			registerSettings: async (s: any) => { calls.push({ name: 'registerSettings', args: [s] }); },
			value: async (k: string) => values[k],
			setValue: async (k: string, v: any) => { values[k] = v; },
			onChange: async (cb: any) => { onChange = cb; },
		},
		commands: { register: async (c: any) => { commands[c.name] = c; } },
		views: { menuItems: { create: async (...args: any[]) => { calls.push({ name: 'menuItems.create', args }); } } },
		workspace: {
			selectedNote: async () => note,
			onNoteSelectionChange: async (cb: any) => { onSelect = cb; },
		},
		data: { get: async () => ({ items: folders, has_more: false }), userDataGet: async () => undefined },
		plugins: { dataDir: async () => '/data' },
		window: {
			loadChromeCssFile: async (path: string) => { loaded.push({ kind: 'chrome', path, content: files[path] }); },
			loadNoteCssFile: async (path: string) => { loaded.push({ kind: 'note', path, content: files[path] }); },
		},
		shouldUseDarkColors: async () => dark,
	};
	const deps = {
		every: (fn: () => Promise<void>) => { tick = fn; },
		writeFile: async (path: string, content: string) => {
			if (opts.failWrite) throw new Error('read-only');
			files[path] = content;
		},
	};
	return {
		api, deps, values, loaded, calls, commands,
		setDark: (d: boolean) => { dark = d; },
		selectNote: (n: { parent_id: string } | null) => { note = n; return (onSelect as any)(); },
		change: (keys: string[]) => (onChange as any)({ keys }),
		tick: () => (tick as any)(),
		last: (kind: string) => [...loaded].reverse().find(l => l.kind === kind),
	};
}

const t = messagesFor('en');
const start = async (opts: Opts = {}) => { const f = fake(opts); await setupTheme(f.api as any, 'notebookMultitool', t, f.deps); return f; };

describe('settings and command', () => {
	test('the style is off by default and can be switched; the notebook accent is on', async () => {
		const f = await start();
		const s = f.calls.find(c => c.name === 'registerSettings')?.args[0];
		expect(s[THEME_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: false, public: true, section: 'notebookMultitool' });
		expect(s[ACCENT_SETTING]).toMatchObject({ type: SettingItemType.Bool, value: true, public: true });
	});

	test('a View menu command switches the style on and off', async () => {
		const f = await start();
		expect(f.calls.find(c => c.name === 'menuItems.create')?.args.slice(1)).toEqual([TOGGLE_STYLE_COMMAND, MenuItemLocation.View]);
		await f.commands[TOGGLE_STYLE_COMMAND].execute();
		expect(f.values[THEME_SETTING]).toBe(true);
		expect(f.last('chrome')?.content).toContain('notDIRK style (dark)');
		await f.commands[TOGGLE_STYLE_COMMAND].execute();
		expect(f.values[THEME_SETTING]).toBe(false);
		expect(f.last('chrome')?.content).toBe('');
		expect(f.last('note')?.content).toBe('');
	});
});

describe('applying the style', () => {
	test('off: no stylesheet is loaded at all', async () => {
		const f = await start();
		await f.tick();
		expect(f.loaded).toEqual([]);
	});

	test('on with a dark Joplin theme: dark style for window and note, from the plugin data folder', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		expect(f.last('chrome')).toMatchObject({ path: '/data/notdirk-chrome.css' });
		expect(f.last('chrome')?.content).toContain('notDIRK style (dark)');
		expect(f.last('note')).toMatchObject({ path: '/data/notdirk-note.css' });
		expect(f.last('note')?.content).toContain('@media screen');
	});

	test('follows Joplin: switching Joplin to a light theme switches to the light style, no restart', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		f.setDark(false);
		await f.tick();
		expect(f.last('chrome')?.content).toContain('notDIRK style (light)');
	});

	test('nothing is reloaded while nothing changes', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		const n = f.loaded.length;
		await f.tick();
		await f.tick();
		expect(f.loaded.length).toBe(n);
	});

	test('switching it on in the settings applies at once', async () => {
		const f = await start();
		f.values[THEME_SETTING] = true;
		await f.change([THEME_SETTING]);
		expect(f.last('chrome')?.content).toContain('notDIRK style');
	});

	test('a failing write is logged, Joplin keeps running', async () => {
		const spy = jest.spyOn(console, 'info').mockImplementation(() => undefined);
		const f = fake({ values: { [THEME_SETTING]: true }, failWrite: true });
		await expect(setupTheme(f.api as any, 'notebookMultitool', t, f.deps)).resolves.toBeUndefined();
		expect(f.loaded).toEqual([]);
		spy.mockRestore();
	});
});

describe('notebook accent', () => {
	test('the accent is the colour of the current note\'s notebook (inherited)', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		expect(f.last('chrome')?.content).toContain(`--nd-notebook: ${COLORS.red}`);
		expect(f.last('note')?.content).toContain(`--nd-notebook: ${COLORS.red}`);
	});

	test('follows the selected note', async () => {
		const f = await start({ values: { [THEME_SETTING]: true } });
		await f.selectNote({ parent_id: 'p' });
		expect(f.last('chrome')?.content).toContain('--nd-notebook: #00F2FF');
	});

	test('switched off, the accent is always cyan', async () => {
		const f = await start({ values: { [THEME_SETTING]: true, [ACCENT_SETTING]: false } });
		expect(f.last('chrome')?.content).toContain('--nd-notebook: #00F2FF');
	});

	test('no note selected: cyan', async () => {
		const f = await start({ values: { [THEME_SETTING]: true }, note: null });
		expect(f.last('chrome')?.content).toContain('--nd-notebook: #00F2FF');
	});
});
