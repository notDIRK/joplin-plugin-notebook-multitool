import { buildTagRows, buildSearchRows, parseSearches, newSearch, MAX_SEARCHES } from '../src/extra';

const tags = [
	{ id: 't1', title: 'projekt/alpha' },
	{ id: 't2', title: 'projekt/beta' },
	{ id: 't3', title: 'offen' },
	{ id: 't4', title: 'projekt' },
	{ id: 't5', title: 'Ärger/später' },
];

describe('buildTagRows', () => {
	test('tags with "/" form a tree; groups without an own tag exist only as folders of the tree', () => {
		const rows = buildTagRows(tags, new Set(['tag:projekt', 'tag:ärger']), new Map(), '');
		expect(rows.map(r => [r.key, r.title, r.depth, r.id])).toEqual([
			['tag:ärger', 'Ärger', 0, ''],
			['tag:ärger/später', 'später', 1, 't5'],
			['tag:offen', 'offen', 0, 't3'],
			['tag:projekt', 'projekt', 0, 't4'],
			['tag:projekt/alpha', 'alpha', 1, 't1'],
			['tag:projekt/beta', 'beta', 1, 't2'],
		]);
		expect(rows[0]).toMatchObject({ kind: 'tag', hasChildren: true, expanded: true });
	});

	test('collapsed groups hide their children', () => {
		expect(buildTagRows(tags, new Set(), new Map(), '').map(r => r.key)).toEqual(['tag:ärger', 'tag:offen', 'tag:projekt']);
	});

	test('an expanded tag lists its notes; keys stay unique when a note has two tags', () => {
		const notes = new Map([['t3', [{ id: 'n1', title: 'A' }]], ['t4', [{ id: 'n1', title: 'A' }]]]);
		const rows = buildTagRows(tags, new Set(['tag:offen', 'tag:projekt']), notes, '', 'n1');
		const noteRows = rows.filter(r => r.kind === 'note');
		expect(noteRows.map(r => r.key)).toEqual(['tag:offen>n1', 'tag:projekt>n1']);
		expect(noteRows.every(r => r.id === 'n1' && r.selected)).toBe(true);
		expect(rows.find(r => r.key === 'tag:offen')?.hasChildren).toBe(true);
	});

	test('the filter keeps matching tags and their groups', () => {
		expect(buildTagRows(tags, new Set(), new Map(), 'alp').map(r => r.key)).toEqual(['tag:projekt', 'tag:projekt/alpha']);
	});
});

describe('virtual notebooks', () => {
	test('parseSearches keeps only valid entries', () => {
		const raw = JSON.stringify([
			{ id: 's1', name: 'Open tasks', query: 'type:todo iscompleted:0' },
			{ id: 's2', name: '', query: 'x' },
			{ id: 's3', name: 'No query', query: '   ' },
			'garbage',
			{ id: 's1', name: 'Duplicate id', query: 'y' },
		]);
		expect(parseSearches(raw)).toEqual([{ id: 's1', name: 'Open tasks', query: 'type:todo iscompleted:0' }]);
		expect(parseSearches('{')).toEqual([]);
		expect(parseSearches(undefined)).toEqual([]);
	});

	test('newSearch trims, limits length and refuses empty values', () => {
		expect(newSearch(' Projekt ', ' tag:a tag:b ', 'id1')).toEqual({ id: 'id1', name: 'Projekt', query: 'tag:a tag:b' });
		expect(newSearch('', 'tag:a', 'x')).toBeNull();
		expect(newSearch('a', '', 'x')).toBeNull();
		expect(newSearch('n'.repeat(300), 'q'.repeat(2000), 'x')).toMatchObject({ name: 'n'.repeat(100), query: 'q'.repeat(1000) });
	});

	test('rows: sorted by name, expanded ones list their notes', () => {
		const searches = [{ id: 's2', name: 'Zeta', query: 'z' }, { id: 's1', name: 'Alpha', query: 'a' }];
		const rows = buildSearchRows(searches, new Set(['search:s2']), new Map([['s2', [{ id: 'n1', title: 'Hit' }]]]), '');
		expect(rows.map(r => [r.key, r.kind, r.depth])).toEqual([['search:s1', 'search', 0], ['search:s2', 'search', 0], ['search:s2>n1', 'note', 1]]);
		expect(rows[0]).toMatchObject({ id: 's1', title: 'Alpha', query: 'a', hasChildren: true });
	});

	test('the filter matches names', () => {
		const rows = buildSearchRows([{ id: 's1', name: 'Alpha', query: 'a' }, { id: 's2', name: 'Beta', query: 'b' }], new Set(), new Map(), 'bet');
		expect(rows.map(r => r.id)).toEqual(['s2']);
	});

	test('there is an upper limit', () => {
		expect(MAX_SEARCHES).toBeGreaterThanOrEqual(50);
		const many = Array.from({ length: MAX_SEARCHES + 5 }, (_, i) => ({ id: `s${i}`, name: `N${i}`, query: 'q' }));
		expect(parseSearches(JSON.stringify(many)).length).toBe(MAX_SEARCHES);
	});
});
