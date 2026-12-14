import { combineBody } from '../src/combine';

describe('combineBody', () => {
	test('each note becomes a heading with its text below, target first', () => {
		expect(combineBody([{ title: 'Beta', body: 'Text B' }, { title: 'Alpha', body: 'Text A' }], 'Untitled'))
			.toBe('# Beta\n\nText B\n\n# Alpha\n\nText A\n');
	});

	test('surrounding blank lines are trimmed; an empty text leaves only the heading', () => {
		expect(combineBody([{ title: 'A', body: '\n\n  x\n\n' }, { title: 'B', body: '' }], 'Untitled')).toBe('# A\n\n  x\n\n# B\n');
	});

	test('a title without text uses the fallback; line breaks in titles become spaces', () => {
		expect(combineBody([{ title: '  ', body: 'x' }, { title: 'a\nb', body: 'y' }], 'Untitled')).toBe('# Untitled\n\nx\n\n# a b\n\ny\n');
	});
});
