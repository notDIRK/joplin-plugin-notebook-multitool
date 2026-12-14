import { buildFolderTree, FolderNode } from './folderTree';
import { Meta } from './meta';

/** A notebook as the data API returns it. */
export interface FolderEntry {
	id: string;
	parent_id: string;
	title: string;
	updated_time?: number;
	deleted_time?: number;
	share_id?: string;
	user_data?: string;
}

/** One visible line of the panel tree. */
export interface ViewRow {
	id: string;
	title: string;
	depth: number;
	hasChildren: boolean;
	expanded: boolean;
	/** Color shown: own or inherited from the nearest parent with one. */
	color?: string;
	ownColor?: string;
	/** Own icon (not inherited). */
	icon?: string;
	favorite: boolean;
	selected: boolean;
}

export interface Favorite {
	id: string;
	title: string;
	/** Titles of the parents, top first, joined with " / ". */
	path: string;
	color?: string;
	icon?: string;
}

export interface View {
	rows: ViewRow[];
	favorites: Favorite[];
}

export function liveFolders(folders: FolderEntry[]): FolderEntry[] {
	return folders.filter(f => !f.deleted_time);
}

export function buildView(folders: FolderEntry[], metas: Map<string, Meta>, expanded: Set<string>, selectedId: string): View {
	const tree = buildFolderTree(folders.map(f => ({ id: f.id, parent_id: f.parent_id, title: f.title, order: metas.get(f.id)?.order })));
	const rows: ViewRow[] = [];
	const favorites: Favorite[] = [];

	const walk = (nodes: FolderNode[], depth: number, inherited: string | undefined, path: string[], visible: boolean) => {
		for (const node of nodes) {
			const meta = metas.get(node.id) ?? {};
			const color = meta.color ?? inherited;
			const isOpen = expanded.has(node.id);
			if (visible) {
				rows.push({
					id: node.id,
					title: node.title,
					depth,
					hasChildren: node.children.length > 0,
					expanded: isOpen && node.children.length > 0,
					color,
					ownColor: meta.color,
					icon: meta.icon,
					favorite: !!meta.favorite,
					selected: node.id === selectedId,
				});
			}
			if (meta.favorite) favorites.push({ id: node.id, title: node.title, path: path.join(' / '), color, icon: meta.icon });
			walk(node.children, depth + 1, color, [...path, node.title], visible && isOpen);
		}
	};
	walk(tree, 0, undefined, [], true);
	return { rows, favorites };
}

/** Parents of a notebook, nearest first. Stops at a missing parent or a loop. */
export function ancestorIds(folders: FolderEntry[], id: string): string[] {
	const byId = new Map(folders.map(f => [f.id, f]));
	const result: string[] = [];
	const seen = new Set([id]);
	for (let cursor = byId.get(id)?.parent_id ?? ''; cursor && byId.has(cursor) && !seen.has(cursor); cursor = byId.get(cursor)?.parent_id ?? '') {
		result.push(cursor);
		seen.add(cursor);
	}
	return result;
}

/** Changes whenever something the panel shows may have changed. */
export function signature(folders: FolderEntry[], selectedId: string): string {
	const parts = folders
		.map(f => JSON.stringify([f.id, f.parent_id, f.title, f.updated_time ?? 0, f.deleted_time ?? 0, f.share_id ?? '', f.user_data ?? '']))
		.sort();
	return `${selectedId}\n${parts.join('\n')}`;
}
