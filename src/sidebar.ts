// "Use the panel instead of Joplin's sidebar": reads Joplin's layout (setting
// ui.layout) and works out what to do. Plugins cannot change the layout
// themselves: Joplin adds every plugin panel on the right, and only the user
// can move it, in Joplin's layout mode. So the plugin hides the sidebar,
// shows the panel and, if the panel is not on the left yet, explains the move.

export interface LayoutState {
	sideBarVisible: boolean;
	/** The panel (or the container holding it) comes before the note list. */
	panelLeft: boolean;
	/** The panel is in the layout and not hidden. */
	panelVisible: boolean;
}

export interface SidebarActions {
	toggleSideBar: boolean;
	showPanel: boolean;
	moveHint: boolean;
}

interface Item { key?: string; visible?: boolean; children?: Item[] }

/** The key Joplin gives a plugin panel in ui.layout. */
export const panelLayoutKey = (pluginId: string, panelId: string) => `plugin-view-${pluginId}-${panelId}`;

const DEFAULT: LayoutState = { sideBarVisible: true, panelLeft: false, panelVisible: false };

function find(item: Item, key: string): Item | null {
	if (item.key === key) return item;
	for (const child of Array.isArray(item.children) ? item.children : []) {
		const hit = child && typeof child === 'object' ? find(child, key) : null;
		if (hit) return hit;
	}
	return null;
}

/** Visible unless the item or one of its containers is switched off. */
function visible(root: Item, key: string): boolean {
	const path = (item: Item): Item[] | null => {
		if (item.key === key) return [item];
		for (const child of Array.isArray(item.children) ? item.children : []) {
			const rest = child && typeof child === 'object' ? path(child) : null;
			if (rest) return [item, ...rest];
		}
		return null;
	};
	const found = path(root);
	return !!found && found.slice(1).every(item => item.visible !== false);
}

export function layoutState(raw: unknown, panelKey: string): LayoutState {
	let layout: unknown = raw;
	if (typeof layout === 'string') {
		try {
			layout = JSON.parse(layout);
		} catch {
			return { ...DEFAULT };
		}
	}
	if (!layout || typeof layout !== 'object' || !Array.isArray((layout as Item).children)) return { ...DEFAULT };
	const root = layout as Item;
	const top = root.children as Item[];
	const indexOf = (key: string) => top.findIndex(child => child && typeof child === 'object' && !!find(child, key));
	const panelIndex = indexOf(panelKey);
	const listIndex = indexOf('noteList');
	const sideBar = find(root, 'sideBar');
	return {
		sideBarVisible: sideBar ? visible(root, 'sideBar') : true,
		panelLeft: panelIndex >= 0 && (listIndex < 0 || panelIndex < listIndex),
		panelVisible: panelIndex >= 0 && visible(root, panelKey),
	};
}

export function sidebarActions(state: LayoutState, on: boolean): SidebarActions {
	if (!on) return { toggleSideBar: !state.sideBarVisible, showPanel: false, moveHint: false };
	return { toggleSideBar: state.sideBarVisible, showPanel: !state.panelVisible, moveHint: !state.panelLeft };
}
