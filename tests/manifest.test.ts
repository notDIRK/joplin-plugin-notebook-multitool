import * as fs from 'fs';
import * as path from 'path';

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/manifest.json'), 'utf8'));

describe('manifest', () => {
	test('runs on desktop and mobile (the timestamp works on both; the tree only on desktop)', () => {
		expect(manifest.platforms).toEqual(['desktop', 'mobile']);
	});
});
