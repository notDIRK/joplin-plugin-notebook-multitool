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

// Fixed locale, so every device shows unordered notebooks in the same order.
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Gap between positions when a level is numbered; leaves room for later drops in between. */
export const ORDER_STEP = 1000;
/** Below this gap a midpoint would lose precision: the level is renumbered instead. */
const MIN_GAP = 1e-6;
/** Longest parent chain we follow in broken data. */
const MAX_DEPTH = 1000;

const hasOrder = (r: FolderRow): boolean => typeof r.order === 'number' && Number.isFinite(r.order);

/** Custom order first (ascending), then the rest by title like Joplin. */
function compare(a: FolderRow, b: FolderRow): number {
	const ao = hasOrder(a);
	const bo = hasOrder(b);
	if (ao && bo && a.order !== b.order) return (a.order as number) - (b.order as number);
	if (ao !== bo) return ao ? -1 : 1;
	return collator.compare(a.title, b.title) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** True if walking up the real parents from id comes back to id. */
function inLoop(byId: Map<string, FolderRow>, id: string): boolean {
	let cursor = byId.get(id)?.parent_id ?? '';
	for (let depth = 0; cursor && depth < MAX_DEPTH; depth++) {
		if (cursor === id) return true;
		cursor = byId.get(cursor)?.parent_id ?? '';
	}
	return false;
}

/**
 * Parent used for display. Loop members and notebooks with a missing parent go to
 * the top level; every other notebook stays under its real parent.
 */
function effectiveParents(rows: FolderRow[]): Map<string, string> {
	const byId = new Map(rows.map(r => [r.id, r]));
	const result = new Map<string, string>();
	for (const row of rows) {
		const parent = byId.has(row.parent_id) && !inLoop(byId, row.id) ? row.parent_id : '';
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

/** True if dragId is target itself or one of its ancestors, by real or displayed parents. */
function isAncestorOrSelf(rows: FolderRow[], parents: Map<string, string>, dragId: string, targetId: string): boolean {
	const byId = new Map(rows.map(r => [r.id, r]));
	for (const step of [(id: string) => byId.get(id)?.parent_id ?? '', (id: string) => parents.get(id) ?? '']) {
		const seen = new Set<string>();
		for (let cursor = targetId; cursor && !seen.has(cursor); cursor = step(cursor)) {
			if (cursor === dragId) return true;
			seen.add(cursor);
		}
	}
	return false;
}

/**
 * Plans a drop. Once every notebook on the target level has an order, only the
 * dragged notebook gets a new value (fewer synced changes, fewer conflicts between
 * devices). A level without a full order, or without room left, is numbered once.
 */
export function planDrop(rows: FolderRow[], dragId: string, targetId: string, where: DropPosition): DropPlan | null {
	const parents = effectiveParents(rows);
	if (!parents.has(dragId) || !parents.has(targetId)) return null;
	if (isAncestorOrSelf(rows, parents, dragId, targetId)) return null;

	const parentId = where === 'inside' ? targetId : (parents.get(targetId) as string);
	const level = rows.filter(r => r.id !== dragId && parents.get(r.id) === parentId).sort(compare);
	const index = where === 'inside' ? level.length : level.findIndex(r => r.id === targetId) + (where === 'after' ? 1 : 0);

	if (parents.get(dragId) === parentId) {
		const current = rows.filter(r => parents.get(r.id) === parentId).sort(compare).findIndex(r => r.id === dragId);
		if (current === index) return null;
	}

	const prev = level[index - 1];
	const next = level[index];
	if (level.every(hasOrder)) {
		let value: number | null = null;
		if (!prev && !next) value = ORDER_STEP;
		else if (!prev) value = (next.order as number) - ORDER_STEP;
		else if (!next) value = (prev.order as number) + ORDER_STEP;
		else if ((next.order as number) - (prev.order as number) > MIN_GAP) value = ((prev.order as number) + (next.order as number)) / 2;
		if (value !== null) return { parentId, order: { [dragId]: value } };
	}
	const ids = level.map(r => r.id);
	ids.splice(index, 0, dragId);
	return { parentId, order: Object.fromEntries(ids.map((id, i) => [id, (i + 1) * ORDER_STEP])) };
}
