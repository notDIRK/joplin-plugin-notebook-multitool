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

describe('planDrop', () => {
	test('dropping before a sibling renumbers that level in the new order', () => {
		expect(planDrop(rows, 'w', 'a', 'before')).toEqual({ parentId: '', order: { w: 0, a: 1, p: 2 } });
	});

	test('dropping after a sibling', () => {
		expect(planDrop(rows, 'a', 'w', 'after')).toEqual({ parentId: '', order: { p: 0, w: 1, a: 2 } });
	});

	test('dropping inside a notebook makes it the last child there', () => {
		expect(planDrop(rows, 'p', 'w', 'inside')).toEqual({ parentId: 'w', order: { w2: 0, w1: 1, p: 2 } });
	});

	test('dropping next to a notebook on another level moves it to that level', () => {
		expect(planDrop(rows, 'w1', 'a', 'after')).toEqual({ parentId: '', order: { a: 0, w1: 1, p: 2, w: 3 } });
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
