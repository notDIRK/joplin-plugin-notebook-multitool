import { COLORS, ReadMeta } from '../meta';

interface Folder { id: string; parent_id: string }

/** Hex colour of a notebook: its own, else the nearest coloured parent's (as in the tree). */
export function notebookColor(folders: Folder[], metas: Map<string, ReadMeta>, folderId: string): string | undefined {
	const byId = new Map(folders.map(f => [f.id, f]));
	const seen = new Set<string>();
	for (let id = folderId; id && byId.has(id) && !seen.has(id); id = byId.get(id)!.parent_id) {
		seen.add(id);
		const name = metas.get(id)?.meta.color;
		if (name) return COLORS[name];
	}
	return undefined;
}
