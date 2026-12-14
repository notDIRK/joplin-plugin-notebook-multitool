import { sortNotes, loadNotes, NOTE_FIELDS } from '../src/notes';

const n = (id: string, title: string, extra: object = {}) => ({ id, title, ...extra });

describe('sortNotes', () => {
	const list = [
		n('a', 'beta', { user_updated_time: 3, user_created_time: 1, order: 20 }),
		n('b', 'Alpha', { user_updated_time: 1, user_created_time: 3, order: 10 }),
		n('c', 'gamma', { user_updated_time: 2, user_created_time: 2, order: 30 }),
	];
	const ids = (field: string, reverse: boolean) => sortNotes(list, field, reverse).map(x => x.id);

	test("like Joplin's note list: by the chosen field, reversed if set", () => {
		expect(ids('user_updated_time', true)).toEqual(['a', 'c', 'b']);
		expect(ids('user_updated_time', false)).toEqual(['b', 'c', 'a']);
		expect(ids('user_created_time', true)).toEqual(['b', 'c', 'a']);
		expect(ids('title', false)).toEqual(['b', 'a', 'c']);
	});

	test('custom order: higher order value first, as in Joplin', () => {
		expect(ids('order', false)).toEqual(['c', 'a', 'b']);
	});

	test('an unknown field sorts by title', () => {
		expect(ids('nonsense', false)).toEqual(['b', 'a', 'c']);
	});

	test('does not change the input', () => {
		const copy = list.map(x => x.id);
		sortNotes(list, 'title', false);
		expect(list.map(x => x.id)).toEqual(copy);
	});
});

describe('loadNotes', () => {
	test('loads every page of the notes of each given notebook, without notes in the trash', async () => {
		const calls: any[] = [];
		const data = {
			get: async (path: string[], query: any) => {
				calls.push([path, query]);
				if (path[1] === 'f1' && query.page === 1) return { items: [n('x', 'X'), n('t', 'Trash', { deleted_time: 5 })], has_more: true };
				if (path[1] === 'f1' && query.page === 2) return { items: [n('y', 'Y')], has_more: false };
				return { items: [], has_more: false };
			},
		};
		const result = await loadNotes({ data } as any, ['f1', 'f2'], { field: 'title', reverse: false });
		expect([...result.keys()]).toEqual(['f1', 'f2']);
		expect(result.get('f1')?.map(x => x.id)).toEqual(['x', 'y']);
		expect(result.get('f2')).toEqual([]);
		expect(calls[0][0]).toEqual(['folders', 'f1', 'notes']);
		expect(calls[0][1].fields).toEqual(NOTE_FIELDS);
	});

	test('a notebook that cannot be read (deleted meanwhile) is skipped, the others load', async () => {
		const data = { get: async (path: string[]) => { if (path[1] === 'gone') throw new Error('404'); return { items: [n('x', 'X')] }; } };
		const result = await loadNotes({ data } as any, ['gone', 'f'], { field: 'title', reverse: false });
		expect(result.has('gone')).toBe(false);
		expect(result.get('f')?.length).toBe(1);
	});
});
