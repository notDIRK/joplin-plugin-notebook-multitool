export interface FolderRow {
	id: string;
	parent_id: string;
	title: string;
	/** Custom position among its siblings; undefined = sort by title. */
	order?: number;
}

export interface FolderNode extends FolderRow {
	children: FolderNode[];
}

export type DropPosition = 'before' | 'after' | 'inside';

export interface DropPlan {
	/** New parent of the dragged notebook ('' = top level). */
	parentId: string;
	/** New positions for every notebook on the target level. */
	order: Record<string, number>;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Custom order first (ascending), then the rest by title like Joplin. */
function compare(a: FolderRow, b: FolderRow): number {
	const ao = typeof a.order === 'number';
	const bo = typeof b.order === 'number';
	if (ao && bo && a.order !== b.order) return (a.order as number) - (b.order as number);
	if (ao !== bo) return ao ? -1 : 1;
	return collator.compare(a.title, b.title) || a.id.localeCompare(b.id);
}

/** Parent used for display: missing parents and parent loops put a notebook at the top level. */
function effectiveParents(rows: FolderRow[]): Map<string, string> {
	const byId = new Map(rows.map(r => [r.id, r]));
	const result = new Map<string, string>();
	for (const row of rows) {
		let parent = byId.has(row.parent_id) ? row.parent_id : '';
		// Walk up; if we come back to this row, the chain is a loop.
		const seen = new Set<string>([row.id]);
		let cursor = parent;
		while (cursor) {
			if (seen.has(cursor)) { parent = ''; break; }
			seen.add(cursor);
			const up = byId.get(cursor);
			cursor = up && byId.has(up.parent_id) ? up.parent_id : '';
		}
		result.set(row.id, parent);
	}
	return result;
}

export function buildFolderTree(rows: FolderRow[]): FolderNode[] {
	const parents = effectiveParents(rows);
	const nodes = new Map<string, FolderNode>(rows.map(r => [r.id, { ...r, children: [] }]));
	const roots: FolderNode[] = [];
	for (const row of rows) {
		const node = nodes.get(row.id) as FolderNode;
		const parent = parents.get(row.id) as string;
		(parent ? (nodes.get(parent) as FolderNode).children : roots).push(node);
	}
	const sort = (list: FolderNode[]) => {
		list.sort(compare);
		for (const n of list) sort(n.children);
	};
	sort(roots);
	return roots;
}

export function planDrop(rows: FolderRow[], dragId: string, targetId: string, where: DropPosition): DropPlan | null {
	const parents = effectiveParents(rows);
	if (!parents.has(dragId) || !parents.has(targetId)) return null;
	// The target must not be the dragged notebook or lie inside it.
	for (let cursor = targetId; cursor; cursor = parents.get(cursor) as string) {
		if (cursor === dragId) return null;
	}
	const parentId = where === 'inside' ? targetId : (parents.get(targetId) as string);
	const siblings = rows
		.filter(r => r.id !== dragId && parents.get(r.id) === parentId)
		.sort(compare)
		.map(r => r.id);
	let index = siblings.length;
	if (where !== 'inside') index = siblings.indexOf(targetId) + (where === 'after' ? 1 : 0);
	siblings.splice(index, 0, dragId);
	return { parentId, order: Object.fromEntries(siblings.map((id, i) => [id, i])) };
}
