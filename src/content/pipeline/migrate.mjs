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
export function planMigration(rootDir) {
  const root = resolve(rootDir);
  const files = readRootMarkdownFiles(root);
  const catalog = scanRootCatalog(root);
  const entries = catalog.entries.map((entry) => {
    const file = files.find((f) => f.name === entry.name);
    const absolutePath = file ? file.absolutePath : join(root, entry.path);
    let sizeBytes;
    let sha256;
    try {
      sizeBytes = statSync(absolutePath).size;
      sha256 = hashFile(absolutePath);
    } catch (error) {
      throw new ContentError('FILE_READ_FAILED', `Cannot read corpus file: ${entry.path}`, error);
    }
    return { ...entry, sourcePath: absolutePath, sizeBytes, sha256 };
  });
  const pathMap = buildPathMap(entries);
  const operations = entries.map((entry, index) => ({
    from: entry.sourcePath,
    to: join(root, ...pathMap.mappings[index].to.split('/')),
    relativeFrom: entry.path,
    relativeTo: pathMap.mappings[index].to,
    sha256: entry.sha256,
    sizeBytes: entry.sizeBytes,
  }));
  return { operations, pathMap, entries, warnings: catalog.warnings };
}

/**
 * Execute a migration plan: copy content into `content/<year>/<theme>/`,
 * verify checksums, retire originals, then write `content/path-map.json`.
 */
