import { checkVersion } from '../scripts/checkVersion';

describe('checkVersion (release gate: tag = package.json = manifest.json)', () => {
	test('passes when tag, package and manifest agree', () => {
		expect(checkVersion('v1.0.0', '1.0.0', '1.0.0')).toEqual({ ok: true, errors: [] });
	});

	test('fails when the tag differs from package.json', () => {
		const r = checkVersion('v1.0.1', '1.0.0', '1.0.0');
		expect(r.ok).toBe(false);
		expect(r.errors.join('\n')).toMatch(/tag v1\.0\.1.*package\.json 1\.0\.0/);
	});

	test('fails when manifest.json differs from package.json', () => {
		const r = checkVersion('v1.0.0', '1.0.0', '1.0.1');
		expect(r.ok).toBe(false);
		expect(r.errors.join('\n')).toMatch(/manifest\.json 1\.0\.1/);
	});

	test('fails when the tag has no leading v', () => {
		expect(checkVersion('1.0.0', '1.0.0', '1.0.0').ok).toBe(false);
	});

	test('fails on a tag that is not plain SemVer', () => {
		expect(checkVersion('v1.0', '1.0', '1.0').ok).toBe(false);
		expect(checkVersion('v1.0.0-beta1', '1.0.0-beta1', '1.0.0-beta1').ok).toBe(false);
	});
});
