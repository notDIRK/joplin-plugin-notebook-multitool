import type Joplin from 'api/Joplin';
import { MenuItemLocation, SettingItemType, ToolbarButtonLocation } from 'api/types';
import { DEFAULT_TEMPLATE, renderStamp, StampContext } from './stamp';
import { languageOf, Messages, messagesFor } from './messages';

// Own names: Insert Timestamp registers "insertTimestamp", and both plugins may be installed.
export const COMMAND_NAME = 'notebookMultitool.insertTimestamp';
export const EDIT_COMMAND = 'notebookMultitool.editTimestampTemplate';
export const RESET_COMMAND = 'notebookMultitool.resetTimestampTemplate';
// Not taken by Joplin's default keymap (Ctrl+Alt+T is "setTags"). Users can
// change it under Tools > Options > Keyboard Shortcuts.
export const ACCELERATOR = 'Ctrl+Alt+D';
export const TEMPLATE_SETTING = 'notebookMultitool.timestamp.template';
export const USER_SETTING = 'notebookMultitool.timestamp.userName';
const DIALOG_ID = 'notebookMultitoolTimestampDialog';
const FORM = 'stamp';

type PluginApi = Pick<Joplin, 'settings' | 'commands' | 'views' | 'workspace' | 'data'>;

export interface Deps {
	now?: () => Date;
	/** Login name of the computer; throws where there is no OS access (mobile). */
	osUser?: () => string;
	/** Computer name; throws where there is no OS access (mobile). */
	osHost?: () => string;
}

function defaultOsUser(): string {
	// Loaded lazily: the module only exists on desktop.
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	return require('os').userInfo().username;
}

function defaultOsHost(): string {
	// eslint-disable-next-line @typescript-eslint/no-var-requires
	return require('os').hostname();
}

/** Longest notebook chain we follow; guards against a parent loop in broken data. */
const MAX_PATH_DEPTH = 32;

/** The timestamp feature (formerly the plugin Insert Timestamp). Its settings go into `section`. */
export async function setupTimestamp(joplin: PluginApi, section: string, deps: Deps = {}): Promise<void> {
	const now = deps.now ?? (() => new Date());
	const osUser = deps.osUser ?? defaultOsUser;
	const osHost = deps.osHost ?? defaultOsHost;
	const locale = await joplin.settings.globalValue('locale');
	const t = messagesFor(locale);
	const language = languageOf(locale);

	await joplin.settings.registerSettings({
		[TEMPLATE_SETTING]: {
			value: DEFAULT_TEMPLATE,
			type: SettingItemType.String,
			public: true,
			section,
			label: t.templateLabel,
			description: `${t.templateDescription} ${t.sectionDescription}`,
		},
		[USER_SETTING]: {
			value: '',
			type: SettingItemType.String,
			public: true,
			section,
			label: t.userLabel,
			description: t.userDescription,
		},
	});

	const fromOs = (read: () => string): string => {
		try {
			return read() || '';
		} catch {
			return '';
		}
	};

	const notebookPath = async (folderId: string): Promise<{ title: string; path: string }> => {
		const titles: string[] = [];
		const seen = new Set<string>();
		let id = folderId;
		for (let depth = 0; id && depth < MAX_PATH_DEPTH && !seen.has(id); depth++) {
			seen.add(id);
			let folder;
			try {
				folder = await joplin.data.get(['folders', id], { fields: ['title', 'parent_id'] });
			} catch {
				break; // A missing parent ends the path; what we have so far stays.
			}
			titles.unshift(folder?.title || '');
			id = folder?.parent_id || '';
		}
		return { title: titles[titles.length - 1] ?? '', path: titles.join(' / ') };
	};

	const context = async (): Promise<StampContext> => {
		const user = String((await joplin.settings.value(USER_SETTING)) || '').trim() || fromOs(osUser);
		let note = '';
		let noteId = '';
		let notebookId = '';
		let notebook = '';
		let path = '';
		try {
			const selected = await joplin.workspace.selectedNote();
			if (selected) {
				note = selected.title || '';
				noteId = selected.id || '';
				notebookId = selected.parent_id || '';
				({ title: notebook, path } = await notebookPath(notebookId));
			}
		} catch {
			// No note or no notebook: the placeholders stay empty.
		}
		let timeZone = '';
		try {
			timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
		} catch {
			// Older JavaScript engines: leave it empty.
		}
		return {
			date: now(), locale: language, user, note, notebook,
			noteId, notebookId, path, timeZone, host: fromOs(osHost),
		};
	};

	const preview = async (template: string) => renderStamp(template, await context());

	await joplin.commands.register({
		name: COMMAND_NAME,
		label: t.commandLabel,
		iconName: 'fas fa-clock',
		execute: async () => {
			const template = await joplin.settings.value(TEMPLATE_SETTING);
			await joplin.commands.execute('insertText', await preview(template));
		},
	});

	await joplin.commands.register({
		name: RESET_COMMAND,
		label: t.resetLabel,
		execute: async () => {
			await joplin.settings.setValue(TEMPLATE_SETTING, DEFAULT_TEMPLATE);
			await joplin.views.dialogs.showToast({ message: t.resetDone, duration: 4000 });
		},
	});

	const dialog = await joplin.views.dialogs.create(DIALOG_ID);
	// Fixed size with inner scrolling: fitting to the long help text makes the
	// dialog narrow or taller than the window, hiding the buttons.
	await joplin.views.dialogs.setFitToContent(dialog, false);
	await joplin.views.dialogs.setButtons(dialog, [
		{ id: 'ok', title: t.save },
		{ id: 'reset', title: t.reset },
		{ id: 'cancel', title: t.cancel },
	]);
	await joplin.views.panels.onMessage(dialog, async (message: any) => {
		if (message?.type === 'preview') return preview(String(message.template ?? ''));
		return null;
	});

	await joplin.commands.register({
		name: EDIT_COMMAND,
		label: t.editLabel,
		iconName: 'fas fa-clock',
		execute: async () => {
			let template = String((await joplin.settings.value(TEMPLATE_SETTING)) ?? '');
			for (;;) {
				await joplin.views.dialogs.setHtml(dialog, dialogHtml(template, await preview(template), t));
				await joplin.views.dialogs.addScript(dialog, './webview/timestamp-dialog.css');
				await joplin.views.dialogs.addScript(dialog, './webview/timestamp-dialog.js');
				const result = await joplin.views.dialogs.open(dialog);
				if (result.id === 'reset') {
					template = DEFAULT_TEMPLATE;
					continue;
				}
				if (result.id === 'ok') {
					await joplin.settings.setValue(TEMPLATE_SETTING, String(result.formData?.[FORM]?.template ?? template));
				}
				return;
			}
		},
	});

	await joplin.views.toolbarButtons.create('notebookMultitoolTimestampButton', COMMAND_NAME, ToolbarButtonLocation.EditorToolbar);

	// Menus exist only on desktop; on mobile the commands are reached via the
	// toolbar button and the plugin settings.
	await tryMenu(joplin, 'notebookMultitoolTimestampMenu', COMMAND_NAME, MenuItemLocation.Edit, { accelerator: ACCELERATOR });
	await tryMenu(joplin, 'notebookMultitoolTimestampEditMenu', EDIT_COMMAND, MenuItemLocation.Tools);
	await tryMenu(joplin, 'notebookMultitoolTimestampResetMenu', RESET_COMMAND, MenuItemLocation.Tools);
}

async function tryMenu(joplin: PluginApi, id: string, command: string, location: MenuItemLocation, options?: { accelerator: string }) {
	try {
		if (options) await joplin.views.menuItems.create(id, command, location, options);
		else await joplin.views.menuItems.create(id, command, location);
	} catch (error) {
		console.info(`notebook-multitool: menu item ${id} not created:`, error);
	}
}

const escapeHtml = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const rows = (items: { code: string; text: string }[]) =>
	items.map(r => `<tr><td><code>${escapeHtml(r.code)}</code></td><td>${escapeHtml(r.text)}</td></tr>`).join('');

/** HTML of the template dialog. Every user-provided string is escaped. */
export function dialogHtml(template: string, previewText: string, t: Messages): string {
	const examples = t.examples
		.map(e => `<button type="button" class="example" data-template="${escapeHtml(e)}"><code>${escapeHtml(e)}</code></button>`)
		.join(' ');
	return `
<div class="its">
	<h2>${escapeHtml(t.dialogTitle)}</h2>
	<p>${escapeHtml(t.dialogIntro)}</p>
	<form name="${FORM}">
		<input type="text" id="its-template" name="template" value="${escapeHtml(template)}" autocomplete="off" spellcheck="false">
	</form>
	<div class="its-label">${escapeHtml(t.previewLabel)}</div>
	<pre id="its-preview">${escapeHtml(previewText)}</pre>
	<div class="its-label">${escapeHtml(t.examplesLabel)}</div>
	<div class="its-examples">${examples}</div>
	<div class="its-help">
		<div><h3>${escapeHtml(t.helpPlaceholders)}</h3><table>${rows(t.placeholders)}</table>
		<h3>${escapeHtml(t.helpRules)}</h3><ul>${t.rules.map(r => `<li>${escapeHtml(r)}</li>`).join('')}</ul></div>
		<div><h3>${escapeHtml(t.helpDateTokens)}</h3><table>${rows(t.dateTokens)}</table></div>
	</div>
</div>`;
}
