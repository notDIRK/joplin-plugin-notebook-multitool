// Release gate: the pushed tag, package.json and src/manifest.json must name
// the same plain SemVer version. Pre-releases are refused because the Joplin
// plugin directory would offer them to every user as a normal update.
const SEMVER = /^\d+\.\d+\.\d+$/;

export function checkVersion(tag: string, pkg: string, manifest: string) {
	const errors: string[] = [];
	if (!tag.startsWith('v') || !SEMVER.test(tag.slice(1))) {
		errors.push(`tag ${tag} is not of the form vX.Y.Z`);
	} else if (tag.slice(1) !== pkg) {
		errors.push(`tag ${tag} does not match package.json ${pkg}`);
	}
	if (manifest !== pkg) {
		errors.push(`manifest.json ${manifest} does not match package.json ${pkg}`);
	}
	return { ok: errors.length === 0, errors };
}

