import { COLORS, isIcon, Meta, ReadMeta } from './meta';
import { ancestorIds, FolderEntry } from './view';
import { DropPosition, planDrop } from './folderTree';

/** What we write for one notebook: its parent and its synced data. */
export interface FolderState {
	parent_id: string;
	meta: Meta;
}

export interface Change {
	id: string;
	before: FolderState;
	after: FolderState;
}

export type PlanError = 'invalid' | 'shared' | 'readonly';
/** null = nothing to do. `moved` = the dragged notebook gets a new parent. */
export type PlanResult = { moved: boolean; changes: Change[] } | { error: PlanError } | null;

const metaOf = (metas: Map<string, ReadMeta>, id: string): Meta => metas.get(id)?.meta ?? {};
const writable = (metas: Map<string, ReadMeta>, id: string): boolean => metas.get(id)?.writable ?? true;

const clean = (meta: Meta): Meta => {
	const out: Meta = {};
	if (meta.order !== undefined) out.order = meta.order;
	if (meta.favorite) out.favorite = true;
	if (meta.color) out.color = meta.color;
	if (meta.icon) out.icon = meta.icon;
	return out;
};

const same = (a: FolderState, b: FolderState): boolean =>
	a.parent_id === b.parent_id && JSON.stringify(clean(a.meta)) === JSON.stringify(clean(b.meta));

function finish(changes: Change[], metas: Map<string, ReadMeta>, moved: boolean): PlanResult {
	const real = changes.filter(c => !same(c.before, c.after));
	if (!real.length) return null;
	if (real.some(c => !writable(metas, c.id))) return { error: 'readonly' };
	return { moved, changes: real };
}

/**
 * Plans a drag and drop as a list of changes. Refuses drops that would move a
 * notebook into or out of a shared notebook (Joplin Server sharing), because that
 * changes who can see its notes.
 */
export function planMove(folders: FolderEntry[], metas: Map<string, ReadMeta>, dragId: string, targetId: string, where: DropPosition): PlanResult {
	const byId = new Map(folders.map(f => [f.id, f]));
	const drag = byId.get(dragId);
	if (!drag || !byId.has(targetId)) return { error: 'invalid' };
	if (targetId === dragId || ancestorIds(folders, targetId).includes(dragId)) return { error: 'invalid' };

	const plan = planDrop(folders.map(f => ({ id: f.id, parent_id: f.parent_id, title: f.title, order: metaOf(metas, f.id).order })), dragId, targetId, where);
	if (!plan) return null;

	const moved = plan.parentId !== drag.parent_id;
	if (moved) {
		const newShare = plan.parentId ? byId.get(plan.parentId)?.share_id || '' : '';
		if ((drag.share_id || '') !== newShare) return { error: 'shared' };
	}

	const changes: Change[] = Object.entries(plan.order).map(([id, order]) => {
		const folder = byId.get(id) as FolderEntry;
		const meta = clean(metaOf(metas, id));
		return {
			id,
			before: { parent_id: folder.parent_id, meta },
			after: { parent_id: id === dragId ? plan.parentId : folder.parent_id, meta: clean({ ...meta, order }) },
		};
	});
	return finish(changes, metas, moved);
}

/** Plans setting favorite, color or icon of one notebook. */
export function planMetaChange(folders: FolderEntry[], metas: Map<string, ReadMeta>, id: string, patch: Partial<Pick<Meta, 'favorite' | 'color' | 'icon'>>): PlanResult {
	const folder = folders.find(f => f.id === id);
	if (!folder) return { error: 'invalid' };
	if (patch.color !== undefined && !Object.prototype.hasOwnProperty.call(COLORS, patch.color)) return { error: 'invalid' };
	if (patch.icon !== undefined && !isIcon(patch.icon)) return { error: 'invalid' };
	const meta = clean(metaOf(metas, id));
	return finish([{ id, before: { parent_id: folder.parent_id, meta }, after: { parent_id: folder.parent_id, meta: clean({ ...meta, ...patch }) } }], metas, false);
}

/** The changes that undo `changes`, in reverse order. */
export function invert(changes: Change[]): Change[] {
	return [...changes].reverse().map(c => ({ id: c.id, before: c.after, after: c.before }));
}
