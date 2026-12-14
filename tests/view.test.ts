import { buildView, liveFolders, ancestorIds, signature, FolderEntry } from '../src/view';
import { Meta } from '../src/meta';

const folders: FolderEntry[] = [
	{ id: 'w', parent_id: '', title: 'Work' },
	{ id: 'w1', parent_id: 'w', title: 'Projects' },
	{ id: 'w11', parent_id: 'w1', title: 'Alpha' },
	{ id: 'w2', parent_id: 'w', title: 'Meetings' },
	{ id: 'p', parent_id: '', title: 'Private' },
];

const view = (opts: { metas?: Record<string, Meta>; expanded?: string[]; selected?: string } = {}) =>
	buildView(folders, new Map(Object.entries(opts.metas ?? {})), new Set(opts.expanded ?? []), opts.selected ?? '');

describe('buildView', () => {
	test('only expanded branches are visible, with their depth', () => {
		expect(view().rows.map(r => r.id)).toEqual(['p', 'w']);
		const open = view({ expanded: ['w'] }).rows;
		expect(open.map(r => [r.id, r.depth])).toEqual([['p', 0], ['w', 0], ['w2', 1], ['w1', 1]]);
		expect(open.find(r => r.id === 'w')).toMatchObject({ hasChildren: true, expanded: true });
		expect(open.find(r => r.id === 'w2')).toMatchObject({ hasChildren: false });
	});

	test('a collapsed parent hides grandchildren even if they are marked expanded', () => {
		expect(view({ expanded: ['w1'] }).rows.map(r => r.id)).toEqual(['p', 'w']);
	});

	test('the synced order sorts siblings', () => {
		expect(view({ metas: { w: { order: 1 }, p: { order: 2 } } }).rows.map(r => r.id)).toEqual(['w', 'p']);
	});

	test('children inherit a color; their own color wins', () => {
		const rows = view({ expanded: ['w', 'w1'], metas: { w: { color: 'blue' }, w1: { color: 'red' } } }).rows;
		const color = (id: string) => rows.find(r => r.id === id);
		expect(color('w')).toMatchObject({ color: 'blue', ownColor: 'blue' });
		expect(color('w2')).toMatchObject({ color: 'blue', ownColor: undefined });
		expect(color('w1')).toMatchObject({ color: 'red', ownColor: 'red' });
		expect(color('w11')).toMatchObject({ color: 'red' });
		expect(color('p')?.color).toBeUndefined();
	});

	test('favorites come in tree order with their path, also from collapsed branches', () => {
		const favs = view({ metas: { w11: { favorite: true }, p: { favorite: true }, w: { color: 'green' } } }).favorites;
		expect(favs).toEqual([
			{ id: 'p', title: 'Private', path: '', color: undefined },
			{ id: 'w11', title: 'Alpha', path: 'Work / Projects', color: 'green' },
		]);
	});

	test('the selected notebook is marked', () => {
		const rows = view({ selected: 'p' }).rows;
		expect(rows.find(r => r.id === 'p')?.selected).toBe(true);
		expect(rows.find(r => r.id === 'w')?.selected).toBe(false);
	});
});

describe('liveFolders', () => {
	test('notebooks in the trash are left out', () => {
		const ids = liveFolders([
			{ id: 'a', parent_id: '', title: 'A', deleted_time: 0 },
			{ id: 'b', parent_id: '', title: 'B', deleted_time: 1700000000000 },
			{ id: 'c', parent_id: '', title: 'C' },
		]).map(f => f.id);
		expect(ids).toEqual(['a', 'c']);
	});
});

describe('ancestorIds', () => {
	test('lists the parents up to the top, nearest first', () => {
		expect(ancestorIds(folders, 'w11')).toEqual(['w1', 'w']);
		expect(ancestorIds(folders, 'p')).toEqual([]);
		expect(ancestorIds(folders, 'missing')).toEqual([]);
	});

	test('a parent loop ends', () => {
		const loop = [{ id: 'a', parent_id: 'b', title: 'A' }, { id: 'b', parent_id: 'a', title: 'B' }];
		expect(ancestorIds(loop, 'a')).toEqual(['b']);
	});
});

describe('signature', () => {
	const base: FolderEntry[] = [{ id: 'a', parent_id: '', title: 'A', updated_time: 1, user_data: '' }];
	const sig = (change: Partial<FolderEntry>, selected = '') => signature([{ ...base[0], ...change }], selected);

	test('is stable for the same data and independent of the row order', () => {
		const two = [...base, { id: 'b', parent_id: '', title: 'B', updated_time: 2 }];
		expect(signature(two, '')).toBe(signature([...two].reverse(), ''));
	});

	test('changes with title, parent, updated time, user data and selection', () => {
		const s = sig({});
		for (const change of [{ title: 'A2' }, { parent_id: 'x' }, { updated_time: 2 }, { user_data: '{"x":1}' }]) {
			expect(sig(change)).not.toBe(s);
		}
		expect(sig({}, 'a')).not.toBe(s);
	});
});

describe('icon (0.3)', () => {
	test('rows and favorites carry the own icon; children do not inherit it', () => {
		const v = view({ expanded: ['w'], metas: { w: { icon: '💼', favorite: true } } });
		expect(v.rows.find(r => r.id === 'w')?.icon).toBe('💼');
		expect(v.rows.find(r => r.id === 'w2')?.icon).toBeUndefined();
		expect(v.favorites[0].icon).toBe('💼');
	});
});

describe('notes in the tree (0.3)', () => {
	const notes = new Map([
		['w', [{ id: 'n1', title: 'Kick-off', is_todo: 0 }, { id: 'n2', title: 'Call', is_todo: 1, todo_completed: 5 }]],
		['p', []],
	]);
	const withNotes = (expanded: string[], selectedNote = '') =>
		buildView(folders, new Map(), new Set(expanded), '', { notes, selectedNoteId: selectedNote });

	test('an expanded notebook shows its notes after its child notebooks, one level deeper', () => {
		const rows = withNotes(['w']).rows;
		expect(rows.map(r => [r.id, r.kind, r.depth])).toEqual([
			['p', 'folder', 0], ['w', 'folder', 0], ['w2', 'folder', 1], ['w1', 'folder', 1], ['n1', 'note', 1], ['n2', 'note', 1],
		]);
		expect(rows.find(r => r.id === 'n2')).toMatchObject({ todo: true, done: true, parentId: 'w' });
		expect(rows.find(r => r.id === 'n1')).toMatchObject({ todo: false, done: false, hasChildren: false });
	});

	test('with notes shown, a leaf notebook can be opened until it is known to be empty', () => {
		const rows = buildView(folders, new Map(), new Set(), '', { notes: new Map([['p', []]]), showNotes: true }).rows;
		expect(rows.find(r => r.id === 'p')?.hasChildren).toBe(false);
		const unknown = buildView(folders, new Map(), new Set(), '', { notes: new Map(), showNotes: true }).rows;
		expect(unknown.find(r => r.id === 'p')?.hasChildren).toBe(true);
	});

	test('without notes shown, leaf notebooks have no twisty as before', () => {
		expect(view().rows.find(r => r.id === 'p')?.hasChildren).toBe(false);
	});

	test('the open note is marked', () => {
		expect(withNotes(['w'], 'n1').rows.find(r => r.id === 'n1')?.selected).toBe(true);
	});
});

describe('filter (0.3)', () => {
	const notes = new Map([['w', [{ id: 'n1', title: 'Alpha minutes' }, { id: 'n2', title: 'Budget' }]]]);
	const filtered = (filter: string, expanded: string[] = []) =>
		buildView(folders, new Map(), new Set(expanded), '', { notes, filter });

	test('shows matches with their parents opened, nothing else', () => {
		const rows = filtered('alp').rows;
		expect(rows.map(r => r.id)).toEqual(['w', 'w1', 'w11', 'n1']);
		expect(rows.find(r => r.id === 'w11')).toMatchObject({ match: true });
		expect(rows.find(r => r.id === 'w')).toMatchObject({ match: false, expanded: true });
	});

	test('case and accents do not matter', () => {
		expect(filtered('MEETINGS').rows.map(r => r.id)).toContain('w2');
		const accented = buildView([{ id: 'x', parent_id: '', title: 'Café' }], new Map(), new Set(), '', { filter: 'cafe' });
		expect(accented.rows.map(r => r.id)).toEqual(['x']);
	});

	test('a matching notebook shows its content as usual when expanded', () => {
		const rows = filtered('work', ['w']).rows;
		expect(rows.map(r => r.id)).toEqual(['w', 'w2', 'w1', 'n1', 'n2']);
	});

	test('no match: no rows; empty filter: the normal tree', () => {
		expect(filtered('zzz').rows).toEqual([]);
		expect(filtered('  ').rows.map(r => r.id)).toEqual(['p', 'w']);
	});
});

describe('subpages (0.4)', () => {
	// Notes of Private in the order of the note list; b and c are subpages of a, d of c.
	const notes = new Map([['p', [{ id: 'a', title: 'Plan' }, { id: 'b', title: 'Budget' }, { id: 'c', title: 'Contacts' }, { id: 'd', title: 'Dentist' }, { id: 'e', title: 'Email' }]]]);
	const noteParents = new Map([['p', { b: 'a', c: 'a', d: 'c' }]]);
	const rows = (expanded: string[], filter = '', selectedNoteId = '') =>
		buildView(folders, new Map(), new Set(expanded), '', { notes, noteParents, filter, selectedNoteId }).rows.filter(r => r.kind === 'note');

	test('a collapsed note hides its subpages; it shows that it has some', () => {
		expect(rows(['p']).map(r => [r.id, r.depth, r.hasChildren, r.expanded])).toEqual([
			['a', 1, true, false],
			['e', 1, false, false],
		]);
	});

	test('expanded notes show their subpages one level deeper, with the parent note', () => {
		expect(rows(['p', 'a', 'c']).map(r => [r.id, r.depth, r.parentNoteId ?? ''])).toEqual([
			['a', 1, ''],
			['b', 2, 'a'],
			['c', 2, 'a'],
			['d', 3, 'c'],
			['e', 1, ''],
		]);
	});

	test('the filter shows the parents of a matching subpage, opened', () => {
		expect(rows([], 'dentist').map(r => [r.id, r.match])).toEqual([
			['a', false],
			['c', false],
			['d', true],
		]);
	});

	test('a selected subpage opens its parents', () => {
		expect(rows(['p'], '', 'd').map(r => r.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
	});

	test('without hierarchy data the notes stay flat', () => {
		const flat = buildView(folders, new Map(), new Set(['p']), '', { notes }).rows.filter(r => r.kind === 'note');
		expect(flat.map(r => r.depth)).toEqual([1, 1, 1, 1, 1]);
	});
});
