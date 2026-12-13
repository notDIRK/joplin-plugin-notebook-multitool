// CLI for the release workflow: node scripts/check-version.mjs <tag>
// Needs Node >= 22.18 / 24 (loads the TypeScript module via type stripping).
import { readFileSync } from 'node:fs';
import { checkVersion } from './checkVersion.ts';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')).version;
const tag = process.argv[2] ?? '';
const result = checkVersion(tag, read('../package.json'), read('../src/manifest.json'));
for (const e of result.errors) console.error(`::error::${e}`);
if (!result.ok) process.exit(1);
console.log(`version check ok: ${tag} = package.json = manifest.json`);
