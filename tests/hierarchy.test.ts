import {
	HIERARCHY_KEY,
	readHierarchy,
	storedHierarchy,
	hierarchyFromUserData,
	effectiveParents,
	buildNoteTree,
	planSubpage,
	planIndent,
	planOutdent,
	subtree,
	planMoveTree,
	pruneParents,
} from '../src/hierarchy';

const PLUGIN = 'io.github.notdirk.notebook-multitool';
const n = (...ids: string[]) => ids.map(id => ({ id, title: id.toUpperCase() }));

describe('format', () => {
	test('reads version 1', () => {
		expect(readHierarchy({ v: 1, p: { b: 'a' } })).toEqual({ parents: { b: 'a' }, writable: true });
	});

	test('nothing stored = empty and writable', () => {
		expect(readHierarchy(undefined)).toEqual({ parents: {}, writable: true });
	});

	test('an unknown version is read but stays read-only', () => {
		expect(readHierarchy({ v: 2, p: { b: 'a' } })).toEqual({ parents: { b: 'a' }, writable: false });
	});

	test('broken entries are dropped: not strings, empty, self, too long', () => {
		expect(readHierarchy({ v: 1, p: { b: 'a', c: 5, d: '', e: 'e', ['x'.repeat(65)]: 'a', f: 'y'.repeat(65) } }).parents).toEqual({ b: 'a' });
	});

	test('stores version 1; nothing set = null (key is deleted)', () => {
		expect(storedHierarchy({ b: 'a' })).toEqual({ v: 1, p: { b: 'a' } });
		expect(storedHierarchy({})).toBeNull();
	});

	test('reads from the raw user_data field; deleted entry = empty', () => {
		const raw = JSON.stringify({ [PLUGIN]: { [HIERARCHY_KEY]: { v: { v: 1, p: { b: 'a' } }, t: 1 } } });
		expect(hierarchyFromUserData(raw, PLUGIN).parents).toEqual({ b: 'a' });
		const gone = JSON.stringify({ [PLUGIN]: { [HIERARCHY_KEY]: { v: { v: 1, p: { b: 'a' } }, t: 1, d: 1 } } });
		expect(hierarchyFromUserData(gone, PLUGIN).parents).toEqual({});
		expect(hierarchyFromUserData('not json', PLUGIN).parents).toEqual({});
	});

	test('the key differs from the notebook data key', () => {
		expect(HIERARCHY_KEY).not.toBe('m');
	});
});

describe('effectiveParents', () => {
	test('entries whose child or parent is not in the notebook are ignored (moved away, trashed, deleted)', () => {
		expect(effectiveParents({ b: 'a', c: 'gone', gone2: 'a' }, ['a', 'b', 'c'])).toEqual(new Map([['b', 'a']]));
	});

	test('loop members go to the top level; notes below a loop stay below their parent', () => {
		const result = effectiveParents({ a: 'b', b: 'a', c: 'a' }, ['a', 'b', 'c']);
		expect(result.has('a')).toBe(false);
		expect(result.has('b')).toBe(false);
		expect(result.get('c')).toBe('a');
	});
});

describe('buildNoteTree', () => {
	test('children follow their parent, in the order of the note list; depth counts levels', () => {
		const rows = buildNoteTree(n('c', 'a', 'b', 'd'), { a: 'd', b: 'a' });
		expect(rows.map(r => [r.note.id, r.level, r.parentId, r.hasChildren])).toEqual([
			['c', 0, '', false],
			['d', 0, '', true],
			['a', 1, 'd', true],
			['b', 2, 'a', false],
		]);
	});

	test('a trashed parent (not in the list) lets its children move up; they come back when it returns', () => {
		expect(buildNoteTree(n('b', 'c'), { b: 'a', c: 'b' }).map(r => [r.note.id, r.level])).toEqual([['b', 0], ['c', 1]]);
		expect(buildNoteTree(n('a', 'b', 'c'), { b: 'a', c: 'b' }).map(r => [r.note.id, r.level])).toEqual([['a', 0], ['b', 1], ['c', 2]]);
	});
});

describe('planSubpage', () => {
	const ids = ['a', 'b', 'c'];
	test('makes a note the child of another', () => {
		expect(planSubpage({}, ids, 'b', 'a')).toEqual({ parents: { b: 'a' } });
	});

	test('refuses self and loops', () => {
		expect(planSubpage({}, ids, 'a', 'a')).toEqual({ error: 'invalid' });
		expect(planSubpage({ b: 'a', c: 'b' }, ids, 'a', 'c')).toEqual({ error: 'invalid' });
	});

	test('refuses notes that are not in the notebook', () => {
		expect(planSubpage({}, ids, 'x', 'a')).toEqual({ error: 'invalid' });
		expect(planSubpage({}, ids, 'a', 'x')).toEqual({ error: 'invalid' });
	});

	test('nothing to do = null', () => {
		expect(planSubpage({ b: 'a' }, ids, 'b', 'a')).toBeNull();
	});

	test('top level: parent "" removes the entry', () => {
		expect(planSubpage({ b: 'a' }, ids, 'b', '')).toEqual({ parents: {} });
	});

	test('a subpage keeps its own children', () => {
		expect(planSubpage({ c: 'b' }, ids, 'b', 'a')).toEqual({ parents: { c: 'b', b: 'a' } });
	});
});

describe('Tab and Shift+Tab', () => {
	// Note list order: a, b, c, d. b is below a.
	const list = n('a', 'b', 'c', 'd');
	test('Tab makes the note a child of the sibling above it', () => {
		expect(planIndent({ b: 'a' }, list, 'c')).toEqual({ parents: { b: 'a', c: 'a' } });
	});

	test('Tab on a subpage uses the sibling above on the same level', () => {
		expect(planIndent({ b: 'a', c: 'a' }, list, 'c')).toEqual({ parents: { b: 'a', c: 'b' } });
	});

	test('Tab on the first note of a level does nothing', () => {
		expect(planIndent({ b: 'a' }, list, 'a')).toBeNull();
		expect(planIndent({ b: 'a' }, list, 'b')).toBeNull();
	});

	test('Shift+Tab moves the note one level up', () => {
		expect(planOutdent({ b: 'a', c: 'b' }, list, 'c')).toEqual({ parents: { b: 'a', c: 'a' } });
		expect(planOutdent({ b: 'a' }, list, 'b')).toEqual({ parents: {} });
	});

	test('Shift+Tab on the top level does nothing', () => {
		expect(planOutdent({}, list, 'a')).toBeNull();
	});
});

describe('moving a note with its subpages to another notebook', () => {
	test('subtree lists the note and everything below it, parents first', () => {
		expect(subtree({ b: 'a', c: 'b', d: 'a', e: 'x' }, ['a', 'b', 'c', 'd', 'e', 'x'], 'a')).toEqual(['a', 'b', 'c', 'd']);
	});

	test('the moved note lands on the top level of the target; its subpages keep their places below it', () => {
		const result = planMoveTree({ a: 'p', b: 'a', c: 'b', q: 'p' }, ['p', 'a', 'b', 'c', 'q'], { z: 'y' }, 'a');
		expect(result).toEqual({
			notes: ['a', 'b', 'c'],
			source: { q: 'p' },
			target: { z: 'y', b: 'a', c: 'b' },
		});
	});

	test('a note without subpages moves alone; its stale entry leaves the source', () => {
		expect(planMoveTree({ a: 'p' }, ['p', 'a'], {}, 'a')).toEqual({ notes: ['a'], source: {}, target: {} });
	});

	test('target parent: the moved note goes below it', () => {
		expect(planMoveTree({}, ['a', 'b'], {}, 'a', 't')).toEqual({ notes: ['a'], source: {}, target: { a: 't' } });
	});
});

describe('pruneParents (before writing)', () => {
	test('keeps entries of notes in the trash of this notebook, drops entries of notes that left it', () => {
		// known = live notes and trashed notes of the notebook
		expect(pruneParents({ b: 'a', c: 'gone', gone: 'a' }, new Set(['a', 'b', 'c']))).toEqual({ b: 'a' });
	});
});

describe('notePath (0.4: path in tags, virtual notebooks, all notes)', () => {
	const { notePath } = require('../src/hierarchy');
	const notes: Record<string, { title: string; parent_id: string; deleted_time?: number }> = {
		a: { title: 'Plan', parent_id: 'F' },
		b: { title: 'Budget', parent_id: 'F' },
		c: { title: 'Costs', parent_id: 'F' },
		x: { title: 'Elsewhere', parent_id: 'G' },
		t: { title: 'Trashed', parent_id: 'F', deleted_time: 5 },
	};
	const lookup = (id: string) => notes[id];

	test('titles of the parent notes, top first', () => {
		expect(notePath('c', 'F', { b: 'a', c: 'b' }, lookup)).toEqual(['Plan', 'Budget']);
	});

	test('a top-level note has no path', () => {
		expect(notePath('a', 'F', { b: 'a' }, lookup)).toEqual([]);
	});

	test('stops at a parent in another notebook, in the trash or unknown', () => {
		expect(notePath('c', 'F', { c: 'x' }, lookup)).toEqual([]);
		expect(notePath('c', 'F', { c: 't' }, lookup)).toEqual([]);
		expect(notePath('c', 'F', { c: 'nope' }, lookup)).toEqual([]);
	});

	test('a loop shows nothing instead of hanging', () => {
		expect(notePath('a', 'F', { a: 'b', b: 'a' }, lookup)).toEqual([]);
	});

	test('missing lists the parent ids that still have to be loaded', () => {
		const { missingParents } = require('../src/hierarchy');
		expect(missingParents('c', { b: 'a', c: 'b' }, (id: string) => (id === 'b' ? notes.b : undefined))).toEqual(['a']);
	});
});
