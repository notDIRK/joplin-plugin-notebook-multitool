import { planMove, planMetaChange, invert, Change } from '../src/moves';
import { ReadMeta } from '../src/meta';
import { FolderEntry } from '../src/view';

const folders: FolderEntry[] = [
	{ id: 'a', parent_id: '', title: 'A' },
	{ id: 'b', parent_id: '', title: 'B' },
	{ id: 'c', parent_id: '', title: 'C' },
	{ id: 'c1', parent_id: 'c', title: 'C1' },
];

const metas = (m: Record<string, ReadMeta['meta']>, readonly: string[] = []) =>
	new Map(Object.entries(m).map(([id, meta]) => [id, { meta, writable: !readonly.includes(id) }]));

describe('planMove', () => {
	test('reordering on a fully ordered level writes only the dragged notebook', () => {
		const result = planMove(folders, metas({ a: { order: 1000 }, b: { order: 2000 }, c: { order: 3000 } }), 'c', 'a', 'before');
		expect(result).toEqual({
			moved: false,
			changes: [{ id: 'c', before: { parent_id: '', meta: { order: 3000 } }, after: { parent_id: '', meta: { order: 0 } } }],
		});
	});

	test('favorite and color survive a move', () => {
		const result = planMove(folders, metas({ a: { order: 1000 }, b: { order: 2000 }, c: { order: 3000, favorite: true, color: 'red' } }), 'c', 'a', 'before');
		expect((result as any).changes[0].after.meta).toEqual({ order: 0, favorite: true, color: 'red' });
	});

	test('a level without order is numbered; unchanged notebooks are not written', () => {
		const result = planMove(folders, metas({}), 'b', 'c', 'after') as { changes: Change[] };
		expect(result.changes.map(c => [c.id, c.after.meta.order])).toEqual([['a', 1000], ['c', 2000], ['b', 3000]]);
	});

	test('dropping into another notebook changes the parent and is marked as a move', () => {
		const result = planMove(folders, metas({}), 'a', 'c', 'inside') as { moved: boolean; changes: Change[] };
		expect(result.moved).toBe(true);
		const a = result.changes.find(c => c.id === 'a');
		expect(a?.before.parent_id).toBe('');
		expect(a?.after.parent_id).toBe('c');
	});

	test('no change gives null', () => {
		expect(planMove(folders, metas({}), 'a', 'b', 'before')).toBeNull();
	});

	test('an impossible drop (into its own child) is invalid', () => {
		expect(planMove(folders, metas({}), 'c', 'c1', 'inside')).toEqual({ error: 'invalid' });
	});

	test('moving out of or into a shared notebook is refused', () => {
		const shared: FolderEntry[] = [
			{ id: 's', parent_id: '', title: 'Shared', share_id: 'S1' },
			{ id: 's1', parent_id: 's', title: 'Inside', share_id: 'S1' },
			{ id: 's2', parent_id: 's', title: 'Inside 2', share_id: 'S1' },
			{ id: 'x', parent_id: '', title: 'Mine' },
		];
		expect(planMove(shared, metas({}), 's1', 'x', 'inside')).toEqual({ error: 'shared' });
		expect(planMove(shared, metas({}), 'x', 's', 'inside')).toEqual({ error: 'shared' });
		expect(planMove(shared, metas({}), 's', 'x', 'inside')).toEqual({ error: 'shared' });
		// Reordering inside the share and the share at the top level is fine.
		expect(planMove(shared, metas({}), 's2', 's1', 'before')).toHaveProperty('changes');
		expect(planMove(shared, metas({}), 'x', 's', 'after')).toHaveProperty('changes');
	});

	test('a notebook with data from a newer version is not overwritten', () => {
		expect(planMove(folders, metas({ a: { order: 1000 }, b: { order: 2000 }, c: { order: 3000 } }, ['c']), 'c', 'a', 'before'))
			.toEqual({ error: 'readonly' });
	});
});

describe('planMetaChange', () => {
	test('sets one field and keeps the others', () => {
		expect(planMetaChange(folders, metas({ a: { order: 5, color: 'red' } }), 'a', { favorite: true })).toEqual({
			moved: false,
			changes: [{ id: 'a', before: { parent_id: '', meta: { order: 5, color: 'red' } }, after: { parent_id: '', meta: { order: 5, color: 'red', favorite: true } } }],
		});
	});

	test('removing a color clears it', () => {
		const result = planMetaChange(folders, metas({ a: { color: 'red' } }), 'a', { color: undefined }) as { changes: Change[] };
		expect(result.changes[0].after.meta).toEqual({});
	});

	test('unknown notebook is invalid, newer data is read-only, no change is null', () => {
		expect(planMetaChange(folders, metas({}), 'zz', { favorite: true })).toEqual({ error: 'invalid' });
		expect(planMetaChange(folders, metas({ a: {} }, ['a']), 'a', { favorite: true })).toEqual({ error: 'readonly' });
		expect(planMetaChange(folders, metas({ a: { favorite: true } }), 'a', { favorite: true })).toBeNull();
	});

	test('an unknown color is invalid', () => {
		expect(planMetaChange(folders, metas({}), 'a', { color: 'chartreuse' })).toEqual({ error: 'invalid' });
	});
});

describe('invert', () => {
	test('swaps before and after, last change first', () => {
		const changes: Change[] = [
			{ id: 'a', before: { parent_id: '', meta: {} }, after: { parent_id: 'c', meta: { order: 1 } } },
			{ id: 'b', before: { parent_id: '', meta: { order: 2 } }, after: { parent_id: '', meta: { order: 3 } } },
		];
		expect(invert(changes)).toEqual([
			{ id: 'b', before: { parent_id: '', meta: { order: 3 } }, after: { parent_id: '', meta: { order: 2 } } },
			{ id: 'a', before: { parent_id: 'c', meta: { order: 1 } }, after: { parent_id: '', meta: {} } },
		]);
	});
});

describe('icon (0.3)', () => {
	test('an icon survives a move', () => {
		const result = planMove(folders, metas({ a: { order: 1000 }, b: { order: 2000 }, c: { order: 3000, icon: '🚀' } }), 'c', 'a', 'before');
		expect((result as any).changes[0].after.meta).toEqual({ order: 0, icon: '🚀' });
	});

	test('setting and removing an icon', () => {
		const set = planMetaChange(folders, metas({}), 'a', { icon: '📚' }) as { changes: Change[] };
		expect(set.changes[0].after.meta).toEqual({ icon: '📚' });
		const removed = planMetaChange(folders, metas({ a: { icon: '📚', color: 'red' } }), 'a', { icon: undefined }) as { changes: Change[] };
		expect(removed.changes[0].after.meta).toEqual({ color: 'red' });
	});

	test('an invalid icon is refused', () => {
		expect(planMetaChange(folders, metas({}), 'a', { icon: 'Hallo' })).toEqual({ error: 'invalid' });
	});
});
