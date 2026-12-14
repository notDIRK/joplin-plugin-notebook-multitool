import { sortNotes, loadNotes, loadAllNotes, NOTE_FIELDS } from '../src/notes';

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

describe('loadAllNotes', () => {
	const make = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, parent_id: 'f', title: `Note ${i}`, is_todo: 0, todo_completed: 0, user_updated_time: i, user_created_time: i, order: 0, deleted_time: 0 }));
	const fake = (notes: any[]) => {
		const queries: any[] = [];
		return {
			queries,
			data: {
				get: async (path: string[], q: any) => {
					expect(path).toEqual(['notes']);
					queries.push(q);
					const start = (q.page - 1) * q.limit;
					return { items: notes.slice(start, start + q.limit), has_more: start + q.limit < notes.length };
				},
			},
		};
	};

	test('loads up to the limit, newest first like Joplin, and says whether there are more', async () => {
		const f = fake(make(250));
		const res = await loadAllNotes(f as any, 200, { field: 'user_updated_time', reverse: true });
		expect(res.notes).toHaveLength(200);
		expect(res.more).toBe(true);
		expect(f.queries[0]).toMatchObject({ order_by: 'user_updated_time', order_dir: 'DESC', limit: 100, fields: NOTE_FIELDS });
		expect(f.queries).toHaveLength(2);
	});

	test('all loaded: no more; notes in the trash are left out', async () => {
		const notes = make(3);
		notes[1].deleted_time = 5;
		const res = await loadAllNotes(fake(notes) as any, 100, { field: 'title', reverse: false });
		expect(res.notes.map(n => n.id)).toEqual(['n0', 'n2']);
		expect(res.more).toBe(false);
	});

	test('title order asks for title ascending, custom order for order descending', async () => {
		const a = fake(make(1));
		await loadAllNotes(a as any, 100, { field: 'title', reverse: false });
		expect(a.queries[0]).toMatchObject({ order_by: 'title', order_dir: 'ASC' });
		const b = fake(make(1));
		await loadAllNotes(b as any, 100, { field: 'order', reverse: false });
		expect(b.queries[0]).toMatchObject({ order_by: 'order', order_dir: 'DESC' });
	});

	test('a failing request gives an empty list instead of an error', async () => {
		const res = await loadAllNotes({ data: { get: async () => { throw new Error('x'); } } } as any, 100, { field: 'title', reverse: false });
		expect(res).toEqual({ notes: [], more: false });
	});
});
