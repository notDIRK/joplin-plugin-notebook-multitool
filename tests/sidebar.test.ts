import { layoutState, panelLayoutKey, sidebarActions } from '../src/sidebar';

const KEY = panelLayoutKey('io.github.notdirk.notebook-multitool', 'notebookMultitool.panel');

const layout = (order: string[], hidden: string[] = []) => ({
	key: 'root',
	children: order.map(key => ({ key, visible: !hidden.includes(key) })),
});

describe('panelLayoutKey', () => {
	test('matches the key Joplin gives a plugin panel in ui.layout', () => {
		expect(KEY).toBe('plugin-view-io.github.notdirk.notebook-multitool-notebookMultitool.panel');
	});
});

describe('layoutState', () => {
	test('default layout: sidebar visible, panel on the right', () => {
		expect(layoutState(layout(['sideBar', 'noteList', 'editor', KEY]), KEY)).toEqual({ sideBarVisible: true, panelLeft: false, panelVisible: true });
	});

	test('panel moved before the note list counts as left, hidden sidebar is seen', () => {
		expect(layoutState(layout([KEY, 'sideBar', 'noteList', 'editor'], ['sideBar']), KEY)).toEqual({ sideBarVisible: false, panelLeft: true, panelVisible: true });
		expect(layoutState(layout(['sideBar', KEY, 'noteList', 'editor']), KEY).panelLeft).toBe(true);
	});

	test('panel inside a container: the container position counts', () => {
		const l = { key: 'root', children: [{ key: 'c1', children: [{ key: KEY }, { key: 'sideBar', visible: false }] }, { key: 'noteList' }, { key: 'editor' }] };
		expect(layoutState(l, KEY)).toEqual({ sideBarVisible: false, panelLeft: true, panelVisible: true });
	});

	test('a layout stored as JSON text is read too', () => {
		expect(layoutState(JSON.stringify(layout([KEY, 'noteList', 'sideBar'])), KEY).panelLeft).toBe(true);
	});

	test('missing or broken layout: Joplin default (sidebar visible, panel right)', () => {
		for (const bad of [undefined, null, '', '{broken', 42, {}, { children: 'x' }]) {
			expect(layoutState(bad, KEY)).toEqual({ sideBarVisible: true, panelLeft: false, panelVisible: false });
		}
	});

	test('a missing visible flag means visible, as in Joplin', () => {
		expect(layoutState({ key: 'root', children: [{ key: 'sideBar' }, { key: 'noteList' }, { key: KEY }] }, KEY).sideBarVisible).toBe(true);
	});
});

describe('sidebarActions', () => {
	test('switching on: hide the sidebar, show the panel, ask to move it left', () => {
		expect(sidebarActions({ sideBarVisible: true, panelLeft: false, panelVisible: false }, true)).toEqual({ toggleSideBar: true, showPanel: true, moveHint: true });
	});

	test('switching on when already set up does nothing', () => {
		expect(sidebarActions({ sideBarVisible: false, panelLeft: true, panelVisible: true }, true)).toEqual({ toggleSideBar: false, showPanel: false, moveHint: false });
	});

	test('switching off brings the sidebar back and leaves the panel alone', () => {
		expect(sidebarActions({ sideBarVisible: false, panelLeft: true, panelVisible: true }, false)).toEqual({ toggleSideBar: true, showPanel: false, moveHint: false });
		expect(sidebarActions({ sideBarVisible: true, panelLeft: true, panelVisible: true }, false)).toEqual({ toggleSideBar: false, showPanel: false, moveHint: false });
	});
});
