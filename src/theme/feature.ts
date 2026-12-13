import type Joplin from 'api/Joplin';
import { MenuItemLocation, SettingItemType } from 'api/types';
import { Messages } from '../messages';
import { loadFolders } from '../load';
import { buildChromeCss, buildNoteCss } from './css';
import { notebookColor } from './accent';

export const THEME_SETTING = 'notebookMultitool.feature.style';
export const ACCENT_SETTING = 'notebookMultitool.style.notebookAccent';
export const TOGGLE_STYLE_COMMAND = 'notebookMultitool.toggleStyle';
const CHROME_FILE = 'notdirk-chrome.css';
const NOTE_FILE = 'notdirk-note.css';
/** How often Joplin's light/dark theme is checked (there is no event for it). */
const POLL_MS = 2000;

type ThemeApi = Pick<Joplin, 'settings' | 'commands' | 'views' | 'workspace' | 'data' | 'plugins' | 'window' | 'shouldUseDarkColors'>;

export interface ThemeDeps {
	every?: (fn: () => Promise<void>, ms: number) => void;
	writeFile?: (path: string, content: string) => Promise<void>;
}

/**
 * The notDIRK style (desktop): a colour layer over Joplin's own theme. It
 * follows Joplin's light or dark theme (and so the system, if Joplin is set to
 * follow it) and changes without a restart.
 */
export async function setupTheme(joplin: ThemeApi, section: string, t: Messages, deps: ThemeDeps = {}): Promise<void> {
	const every = deps.every ?? ((fn, ms) => { setInterval(() => { void fn(); }, ms); });
	const writeFile = deps.writeFile ?? (async (path: string, content: string) => {
		await (joplin as unknown as { require: (m: string) => any }).require('fs-extra').writeFile(path, content, 'utf8');
	});

	await joplin.settings.registerSettings({
		[THEME_SETTING]: {
			value: false,
			type: SettingItemType.Bool,
			public: true,
			section,
			label: t.featureStyleLabel,
			description: t.featureStyleDescription,
		},
		[ACCENT_SETTING]: {
			value: true,
			type: SettingItemType.Bool,
			public: true,
			section,
			label: t.styleAccentLabel,
			description: t.styleAccentDescription,
		},
	});

	const accent = async (): Promise<string | undefined> => {
		if (!(await joplin.settings.value(ACCENT_SETTING))) return undefined;
		try {
			const note = await joplin.workspace.selectedNote();
			if (!note?.parent_id) return undefined;
			const { folders, metas } = await loadFolders(joplin);
			return notebookColor(folders, metas, note.parent_id);
		} catch {
			return undefined;
		}
	};

	let written: string | null = null; // null = never loaded
	const apply = async () => {
		const on = !!(await joplin.settings.value(THEME_SETTING));
		if (!on && written === null) return;
		let chrome = '';
		let note = '';
		if (on) {
			const variant = (await joplin.shouldUseDarkColors()) ? 'dark' : 'light';
			const color = await accent();
			chrome = buildChromeCss(variant, color);
			note = buildNoteCss(variant, color);
		}
		if (chrome + note === written) return;
		try {
			const dir = await joplin.plugins.dataDir();
			// Joplin replaces the stylesheet of an already loaded path, so a
			// rewrite takes effect without a restart.
			await writeFile(`${dir}/${CHROME_FILE}`, chrome);
			await writeFile(`${dir}/${NOTE_FILE}`, note);
			await joplin.window.loadChromeCssFile(`${dir}/${CHROME_FILE}`);
			await joplin.window.loadNoteCssFile(`${dir}/${NOTE_FILE}`);
			written = chrome + note;
		} catch (error) {
			console.info('notebook-multitool: style not applied', error);
		}
	};

	// One run at a time: the poll, a note switch and a setting change may meet.
	let queue: Promise<void> = Promise.resolve();
	const run = () => (queue = queue.then(apply, apply));

	await joplin.settings.onChange(async event => {
		if (event.keys.some(k => k === THEME_SETTING || k === ACCENT_SETTING)) await run();
	});
	await joplin.workspace.onNoteSelectionChange(() => run());
	every(run, POLL_MS);

	await joplin.commands.register({
		name: TOGGLE_STYLE_COMMAND,
		label: t.toggleStyle,
		iconName: 'fas fa-adjust',
		execute: async () => {
			await joplin.settings.setValue(THEME_SETTING, !(await joplin.settings.value(THEME_SETTING)));
			await run();
		},
	});
	try {
		await joplin.views.menuItems.create('notebookMultitoolStyleMenu', TOGGLE_STYLE_COMMAND, MenuItemLocation.View);
	} catch (error) {
		console.info('notebook-multitool: style menu item not created', error);
	}

	await run();
}
