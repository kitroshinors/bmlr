import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ContentError } from '../errors.mjs';
import { isCorpusMarkdown } from '../metadata/filename.mjs';
import { compareStrings } from '../metadata/stats.mjs';
import { buildContentStats, buildPathMap, hashFile, readPathMap, validatePathMap } from '../links/path-map.mjs';
import { scanMigratedCatalog, scanRootCatalog } from '../catalog/index.mjs';

export const MIGRATION_SCHEMA_VERSION = 1;
export const GENERATOR = 'scripts/migrate-content.mjs';

function readRootMarkdownFiles(rootDir) {
  const root = resolve(rootDir);
  const dirents = readdirSync(root, { withFileTypes: true });
  return dirents
    .filter((dirent) => dirent.isFile() && isCorpusMarkdown(dirent.name))
    .sort((a, b) => compareStrings(a.name, b.name))
    .map((dirent) => ({ name: dirent.name, absolutePath: join(root, dirent.name) }));
}

function writeJsonAtomic(target, value) {
  const resolved = resolve(target);
  const temp = `${resolved}.tmp`;
  try {
    mkdirSync(dirname(resolved), { recursive: true });
    writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    renameSync(temp, resolved);
  } catch (error) {
    throw new ContentError('WRITE_FAILED', `Cannot write file: ${resolved}`, error);
  }
}

/**
 * Produce a deterministic migration plan without touching any files.
 * Returns `{ operations, pathMap, entries, warnings }`.
 */
