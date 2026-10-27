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
export function executeMigration(rootDir, { dryRun = false } = {}) {
  const plan = planMigration(rootDir);
  if (dryRun) return { ...plan, applied: false };

  const contentDir = join(resolve(rootDir), 'content');
  try {
    mkdirSync(contentDir, { recursive: true });
  } catch (error) {
    throw new ContentError('CONTENT_DIR_CREATE_FAILED', `Cannot create content directory: ${contentDir}`, error);
  }

  for (const op of plan.operations) {
    if (op.from === op.to) continue;
    mkdirSync(dirname(op.to), { recursive: true });
    try {
      copyFileSync(op.from, op.to);
    } catch (error) {
      throw new ContentError('COPY_FAILED', `Cannot copy ${op.relativeFrom} to ${op.relativeTo}`, error);
    }
  }
  for (const op of plan.operations) {
    if (op.from === op.to) continue;
    if (hashFile(op.to) !== op.sha256) {
      throw new ContentError('COPY_VERIFY_FAILED', `Checksum mismatch after copy: ${op.relativeTo}`);
    }
  }
  for (const op of plan.operations) {
    if (op.from === op.to) continue;
    try {
      rmSync(op.from, { force: true });
    } catch (error) {
      throw new ContentError('REMOVE_FAILED', `Cannot retire original: ${op.relativeFrom}`, error);
    }
  }
  writeJsonAtomic(join(contentDir, 'path-map.json'), plan.pathMap);
  return { ...plan, applied: true };
}

/** Build the machine-readable manifest of the migrated content tree. */
export function buildContentManifest(rootDir, pathMap) {
  const root = resolve(rootDir);
  const catalog = scanMigratedCatalog(root);
  const byPath = new Map(pathMap.mappings.map((m) => [m.to, m.from]));
  const entries = catalog.entries.map((entry) => {
    const absolutePath = join(root, ...entry.path.split('/'));
    return {
      path: entry.path,
      legacyPath: byPath.get(entry.path) ?? null,
      name: entry.name,
      year: entry.year,
      theme: entry.theme,
      column: entry.column,
      topic: entry.topic,
      publisher: entry.publisher,
      sizeBytes: statSync(absolutePath).size,
      sha256: hashFile(absolutePath),
    };
  });
  return {
    schemaVersion: MIGRATION_SCHEMA_VERSION,
    generator: GENERATOR,
    ...buildContentStats(entries),
    warnings: catalog.warnings,
    entries,
  };
}

/** Verify that migrated content, path map and manifest agree with each other. */
