import { notebookColor } from '../../src/theme/accent';
import { COLORS, ReadMeta } from '../../src/meta';

const folders = [
	{ id: 'w', parent_id: '', title: 'Work' },
	{ id: 'w1', parent_id: 'w', title: 'Projects' },
	{ id: 'w2', parent_id: 'w1', title: 'Alpha' },
	{ id: 'p', parent_id: '', title: 'Private' },
];
const metas = (m: Record<string, string>) =>
	new Map<string, ReadMeta>(Object.entries(m).map(([id, color]) => [id, { meta: { color }, writable: true }]));

describe('notebookColor', () => {
	test('a notebook\'s own colour', () => {
		expect(notebookColor(folders, metas({ p: 'green' }), 'p')).toBe(COLORS.green);
	});

	test('inherited from the nearest coloured parent, like in the tree', () => {
		const m = metas({ w: 'red', w1: 'blue' });
		expect(notebookColor(folders, m, 'w2')).toBe(COLORS.blue);
		expect(notebookColor(folders, metas({ w: 'red' }), 'w2')).toBe(COLORS.red);
	});

	test('no colour, unknown colour name or unknown notebook: none', () => {
		expect(notebookColor(folders, metas({}), 'w2')).toBeUndefined();
		expect(notebookColor(folders, metas({ p: 'chartreuse' }), 'p')).toBeUndefined();
		expect(notebookColor(folders, metas({}), 'gone')).toBeUndefined();
	});

	test('a parent loop in broken data ends instead of hanging', () => {
		const loop = [{ id: 'a', parent_id: 'b', title: 'A' }, { id: 'b', parent_id: 'a', title: 'B' }];
		expect(notebookColor(loop, metas({}), 'a')).toBeUndefined();
	});
});
