import { buildFolderTree, planDrop, FolderRow } from '../src/folderTree';

const rows: FolderRow[] = [
	{ id: 'w', parent_id: '', title: 'Work' },
	{ id: 'p', parent_id: '', title: 'Private' },
	{ id: 'a', parent_id: '', title: 'Archive' },
	{ id: 'w1', parent_id: 'w', title: 'Projects' },
	{ id: 'w2', parent_id: 'w', title: 'Meetings' },
];

const titles = (nodes: { title: string }[]) => nodes.map(n => n.title);

describe('buildFolderTree', () => {
	test('without a custom order, notebooks sort by title like Joplin', () => {
		const tree = buildFolderTree(rows);
		expect(titles(tree)).toEqual(['Archive', 'Private', 'Work']);
		expect(titles(tree[2].children)).toEqual(['Meetings', 'Projects']);
	});

	test('title sort ignores case and orders numbers naturally', () => {
		const tree = buildFolderTree([
			{ id: '1', parent_id: '', title: 'b' },
			{ id: '2', parent_id: '', title: 'A' },
			{ id: '3', parent_id: '', title: 'item 10' },
			{ id: '4', parent_id: '', title: 'item 9' },
		]);
		expect(titles(tree)).toEqual(['A', 'b', 'item 9', 'item 10']);
	});

	test('a custom order wins; notebooks without one follow by title', () => {
		const tree = buildFolderTree(rows.map(r => ({ ...r, order: { w: 0, a: 1 }[r.id] })));
		expect(titles(tree)).toEqual(['Work', 'Archive', 'Private']);
	});

	test('a notebook whose parent is missing is shown at the top level', () => {
		const tree = buildFolderTree([...rows, { id: 'x', parent_id: 'gone', title: 'Orphan' }]);
		expect(titles(tree)).toContain('Orphan');
	});

	test('a parent loop in broken data does not hang and shows both notebooks at the top', () => {
		const tree = buildFolderTree([
			{ id: 'l1', parent_id: 'l2', title: 'Loop 1' },
			{ id: 'l2', parent_id: 'l1', title: 'Loop 2' },
		]);
		expect(titles(tree)).toEqual(['Loop 1', 'Loop 2']);
	});
});

const ordered: FolderRow[] = [
	{ id: 'x', parent_id: '', title: 'X', order: 1000 },
	{ id: 'y', parent_id: '', title: 'Y', order: 2000 },
	{ id: 'z', parent_id: '', title: 'Z', order: 3000 },
];

// A -> B -> C -> B: B and C form a loop, A is a normal child of B.
const loop: FolderRow[] = [
	{ id: 'A', parent_id: 'B', title: 'A' },
	{ id: 'B', parent_id: 'C', title: 'B' },
	{ id: 'C', parent_id: 'B', title: 'C' },
];

describe('buildFolderTree: broken data and odd order values', () => {
	test('only loop members go to the top level; a child of a loop member stays under it', () => {
		const tree = buildFolderTree(loop);
		expect(titles(tree)).toEqual(['B', 'C']);
		expect(titles(tree[0].children)).toEqual(['A']);
	});

	test('a notebook that is its own parent is shown at the top level', () => {
		expect(titles(buildFolderTree([{ id: 's', parent_id: 's', title: 'Self' }]))).toEqual(['Self']);
	});

	test('order values that are not finite numbers count as no order', () => {
		const tree = buildFolderTree([
			{ id: '1', parent_id: '', title: 'B', order: NaN },
			{ id: '2', parent_id: '', title: 'A', order: 'x' as any },
			{ id: '3', parent_id: '', title: 'C', order: 5 },
		]);
		expect(titles(tree)).toEqual(['C', 'A', 'B']);
	});

	test('unordered titles sort the same on every device (fixed locale: Ä next to A)', () => {
		const tree = buildFolderTree([
			{ id: '1', parent_id: '', title: 'Zebra' },
			{ id: '2', parent_id: '', title: 'Äpfel' },
		]);
		expect(titles(tree)).toEqual(['Äpfel', 'Zebra']);
	});

	test('equal order values fall back to the title', () => {
		const tree = buildFolderTree([
			{ id: '1', parent_id: '', title: 'B', order: 7 },
			{ id: '2', parent_id: '', title: 'A', order: 7 },
		]);
		expect(titles(tree)).toEqual(['A', 'B']);
	});
});

describe('planDrop: only the dragged notebook is written once a level has an order', () => {
	test('between two ordered neighbours', () => {
		expect(planDrop(ordered, 'z', 'x', 'after')).toEqual({ parentId: '', order: { z: 1500 } });
	});

	test('at the start and at the end', () => {
		expect(planDrop(ordered, 'z', 'x', 'before')).toEqual({ parentId: '', order: { z: 0 } });
		expect(planDrop(ordered, 'x', 'z', 'after')).toEqual({ parentId: '', order: { x: 4000 } });
	});

	test('dropping where it already is gives no plan', () => {
		expect(planDrop(ordered, 'y', 'x', 'after')).toBeNull();
		expect(planDrop(ordered, 'y', 'z', 'before')).toBeNull();
	});

	test('when the gap is used up, the level is renumbered once', () => {
		const tight: FolderRow[] = [
			{ id: 'x', parent_id: '', title: 'X', order: 1 },
			{ id: 'y', parent_id: '', title: 'Y', order: 1 + 1e-10 },
			{ id: 'z', parent_id: '', title: 'Z', order: 3 },
		];
		expect(planDrop(tight, 'z', 'x', 'after')).toEqual({ parentId: '', order: { x: 1000, z: 2000, y: 3000 } });
	});

	test('the real parent chain is checked, not only the displayed one', () => {
		// C is shown at the top (loop), but its real parent is B: B inside C would write a cycle.
		expect(planDrop(loop, 'B', 'C', 'inside')).toBeNull();
	});
});

describe('planDrop', () => {
	test('dropping before a sibling renumbers that level in the new order', () => {
		expect(planDrop(rows, 'w', 'a', 'before')).toEqual({ parentId: '', order: { w: 1000, a: 2000, p: 3000 } });
	});

	test('dropping after a sibling', () => {
		expect(planDrop(rows, 'a', 'w', 'after')).toEqual({ parentId: '', order: { p: 1000, w: 2000, a: 3000 } });
	});

	test('dropping inside a notebook makes it the last child there', () => {
		expect(planDrop(rows, 'p', 'w', 'inside')).toEqual({ parentId: 'w', order: { w2: 1000, w1: 2000, p: 3000 } });
	});

	test('dropping next to a notebook on another level moves it to that level', () => {
		expect(planDrop(rows, 'w1', 'a', 'after')).toEqual({ parentId: '', order: { a: 1000, w1: 2000, p: 3000, w: 4000 } });
	});

	test('a notebook cannot be dropped onto itself or into its own subtree', () => {
		expect(planDrop(rows, 'w', 'w', 'inside')).toBeNull();
		expect(planDrop(rows, 'w', 'w1', 'inside')).toBeNull();
		expect(planDrop(rows, 'w', 'w1', 'before')).toBeNull();
	});

	test('unknown notebooks give no plan', () => {
		expect(planDrop(rows, 'nope', 'w', 'before')).toBeNull();
		expect(planDrop(rows, 'w', 'nope', 'before')).toBeNull();
	});
});
