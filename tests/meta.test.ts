import { readMeta, storedMeta, metaFromUserData, COLORS, META_VERSION, ICONS, isIcon } from '../src/meta';

const PLUGIN = 'io.github.notdirk.notebook-multitool';

describe('readMeta', () => {
	test('reads order, favorite and color of the current version', () => {
		expect(readMeta({ v: 1, o: 2500, f: true, c: 'blue' })).toEqual({
			meta: { order: 2500, favorite: true, color: 'blue' }, writable: true,
		});
	});

	test('nothing stored gives an empty, writable meta', () => {
		expect(readMeta(undefined)).toEqual({ meta: {}, writable: true });
		expect(readMeta(null)).toEqual({ meta: {}, writable: true });
	});

	test('broken fields are ignored, valid ones stay', () => {
		expect(readMeta({ v: 1, o: Infinity, f: 'yes', c: 'javascript:alert(1)' }).meta).toEqual({});
		expect(readMeta({ v: 1, o: '5', f: true, c: 'nope' }).meta).toEqual({ favorite: true });
		expect(readMeta('garbage')).toEqual({ meta: {}, writable: true });
		expect(readMeta([1, 2])).toEqual({ meta: {}, writable: true });
	});

	test('data of a newer plugin version is read but must not be overwritten', () => {
		expect(readMeta({ v: META_VERSION + 1, o: 10, c: 'red', x: 'future' })).toEqual({
			meta: { order: 10, color: 'red' }, writable: false,
		});
	});

	test('a missing or broken version counts as unknown and is not overwritten', () => {
		expect(readMeta({ o: 10 }).writable).toBe(false);
		expect(readMeta({ v: 'one', o: 10 }).writable).toBe(false);
	});

	test('every palette color is accepted', () => {
		for (const c of Object.keys(COLORS)) expect(readMeta({ v: 1, c }).meta.color).toBe(c);
	});
});

describe('storedMeta', () => {
	test('writes only set fields with the version', () => {
		expect(storedMeta({ order: 3000, favorite: true, color: 'green' })).toEqual({ v: 1, o: 3000, f: true, c: 'green' });
		expect(storedMeta({ order: 3000, favorite: false })).toEqual({ v: 1, o: 3000 });
	});

	test('an empty meta is null: the key is deleted instead of written', () => {
		expect(storedMeta({})).toBeNull();
		expect(storedMeta({ favorite: false, color: undefined })).toBeNull();
	});

	test('round trip', () => {
		const meta = { order: -1000.5, favorite: true, color: 'purple' };
		expect(readMeta(storedMeta(meta)).meta).toEqual(meta);
	});
});

describe('metaFromUserData', () => {
	const raw = (value: any, extra: object = {}) => JSON.stringify({ [PLUGIN]: { m: { v: value, t: 1, ...extra } } });

	test('reads the value stored by userDataSet under the plugin id', () => {
		expect(metaFromUserData(raw({ v: 1, o: 7 }), PLUGIN)).toEqual({ meta: { order: 7 }, writable: true });
	});

	test('a deleted value counts as nothing stored', () => {
		expect(metaFromUserData(raw({ v: 1, o: 7 }, { d: 1 }), PLUGIN)).toEqual({ meta: {}, writable: true });
	});

	test('values of other plugins are not read', () => {
		const other = JSON.stringify({ 'other.plugin': { m: { v: { v: 1, o: 7 }, t: 1 } } });
		expect(metaFromUserData(other, PLUGIN).meta).toEqual({});
	});

	test('empty or broken user_data does not throw', () => {
		for (const r of ['', undefined, '{', 'null', '[]', '{"x":1}']) {
			expect(metaFromUserData(r as any, PLUGIN)).toEqual({ meta: {}, writable: true });
		}
	});
});

describe('icon (0.3)', () => {
	test('an emoji icon is read from version 2 data, which stays writable', () => {
		expect(readMeta({ v: 2, o: 5, i: '📁' })).toEqual({ meta: { order: 5, icon: '📁' }, writable: true });
	});

	test('emoji with modifiers or joiners count as one icon', () => {
		for (const i of ['👍🏽', '👩‍💻', '❤️', '🇩🇪']) expect(readMeta({ v: 2, i }).meta.icon).toBe(i);
	});

	test('text, several emoji, markup and overlong values are not an icon', () => {
		for (const i of ['A', 'ab', '1', ' ', '', '📁📁', '<b>', 'x'.repeat(40), 42, null]) {
			expect(readMeta({ v: 2, i }).meta.icon).toBeUndefined();
		}
	});

	test('with an icon the data is stored as version 2, so 0.2 devices do not overwrite it', () => {
		expect(storedMeta({ order: 1000, icon: '⭐' })).toEqual({ v: 2, o: 1000, i: '⭐' });
	});

	test('without an icon the data stays version 1, so 0.2 devices can still write it', () => {
		expect(storedMeta({ order: 1000, color: 'red' })).toEqual({ v: 1, o: 1000, c: 'red' });
	});

	test('version 1 and 2 are writable, version 3 is not', () => {
		expect(readMeta({ v: 1 }).writable).toBe(true);
		expect(readMeta({ v: 2 }).writable).toBe(true);
		expect(readMeta({ v: 3 }).writable).toBe(false);
		expect(META_VERSION).toBe(2);
	});

	test('round trip with icon', () => {
		const meta = { order: 3, favorite: true, color: 'blue', icon: '🚀' };
		expect(readMeta(storedMeta(meta)).meta).toEqual(meta);
	});

	test('ICONS offered in the menu are all valid icons', () => {
		expect(ICONS.length).toBeGreaterThanOrEqual(16);
		for (const i of ICONS) expect(isIcon(i)).toBe(true);
	});
});
