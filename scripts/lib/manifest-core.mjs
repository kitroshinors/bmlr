import { readFileSync, renameSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, sep } from 'node:path';
import {
  ContentError,
  MARKDOWN_EXTENSION,
  PROJECT_DOC_FILES,
  isCorpusMarkdown,
  parseFilename,
  compareStrings,
  countBy,
} from '../src/content/index.mjs';

export const SCHEMA_VERSION = 1;
export const GENERATOR = 'scripts/build-manifest.mjs';
export const ManifestError = ContentError;

/** Root-level project docs that are tooling metadata, not corpus content. */
export const PROJECT_DOC_FILES = new Set([
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  'LICENSE.md',
]);

export function isCorpusMarkdown(name) {
  return (
    typeof name === 'string' &&
    name.toLowerCase().endsWith(MARKDOWN_EXTENSION) &&
    !PROJECT_DOC_FILES.has(name)
  );
}

export class ManifestError extends Error {
  constructor(code, message, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'ManifestError';
    this.code = code;
  }
}

const FILENAME_PATTERN = /^(?:(?<year>\d{4}))?(?<column>[^：]+)：(?<body>.+)\.md$/u;

/**
 * Parse a root corpus Markdown filename of the form
 * `<year><column>：<topic>-<publisher>.md`.
 *
 * Parsing is defensive: unknown shapes never throw, they produce `null`
 * fields plus a warning so the scan can report anomalies instead of crashing.
 */
export function parseFilename(name) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new ManifestError('INVALID_FILENAME', 'Filename must be a non-empty string');
  }
  if (name.includes('/') || name.includes(sep) || name.includes('\\')) {
    throw new ManifestError('INVALID_FILENAME', `Filename must not contain path separators: ${name}`);
  }

  const warnings = [];
  if (!name.toLowerCase().endsWith(MARKDOWN_EXTENSION)) {
    throw new ManifestError('INVALID_EXTENSION', `Expected a ${MARKDOWN_EXTENSION} file: ${name}`);
  }

  const stem = name.slice(0, -MARKDOWN_EXTENSION.length);
  const match = FILENAME_PATTERN.exec(name);

  if (!match) {
    warnings.push('filename does not match `[<year>]<column>：<topic>-<publisher>.md`');
    return {
      name,
      stem,
      year: null,
      column: null,
      topic: null,
      publisher: null,
      warnings,
    };
  }

  const { year, column, body } = match.groups;
  if (!year) {
    warnings.push('missing 4-digit year prefix');
  }
  const trimmedColumn = column.trim();
  const dashIndex = body.lastIndexOf('-');
  const topic = dashIndex > 0 ? body.slice(0, dashIndex).trim() : body.trim();
  const publisher = dashIndex > 0 ? body.slice(dashIndex + 1).trim() : null;

  if (trimmedColumn.length === 0) {
    warnings.push('empty column segment');
  }
  if (topic.length === 0) {
    warnings.push('empty topic segment');
  }
  if (publisher === null || publisher.length === 0) {
    warnings.push('missing publisher segment');
  }
  if (dashIndex === 0) {
    warnings.push('topic starts with a hyphen');
  }

  return {
    name,
    stem,
    year: year ?? null,
    column: trimmedColumn.length > 0 ? trimmedColumn : null,
    topic: topic.length > 0 ? topic : null,
    publisher: publisher && publisher.length > 0 ? publisher : null,
    warnings,
  };
}

function compareStrings(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function countBy(entries, key) {
  const counts = {};
  for (const entry of entries) {
    const value = entry[key];
    if (value === null || value === undefined) continue;
    counts[value] = (counts[value] ?? 0) + 1;
  }
  return Object.fromEntries(Object.keys(counts).sort(compareStrings).map((k) => [k, counts[k]]));
}

/**
 * Scan only the top level of `rootDir` for `.md` regular files.
 * Symlinks and directories are skipped so the manifest never follows links
 * outside of the repository root.
 */
export function scanRootMarkdown(rootDir) {
  const root = resolve(rootDir);
  let stat;
  try {
    stat = statSync(root);
  } catch (error) {
    throw new ManifestError('ROOT_NOT_FOUND', `Cannot access root directory: ${root}`, error);
  }
  if (!stat.isDirectory()) {
    throw new ManifestError('ROOT_NOT_DIRECTORY', `Root path is not a directory: ${root}`);
  }

  let dirents;
  try {
    dirents = readdirSync(root, { withFileTypes: true });
  } catch (error) {
    throw new ManifestError('ROOT_READ_FAILED', `Cannot read root directory: ${root}`, error);
  }

  const entries = [];
  const warnings = [];
  const names = dirents
    .filter((dirent) => dirent.isFile() && dirent.name.toLowerCase().endsWith(MARKDOWN_EXTENSION))
    .map((dirent) => dirent.name)
    .sort(compareStrings);

  for (const name of names) {
    const absolutePath = join(root, name);
    let content;
    let sizeBytes;
    try {
      content = readFileSync(absolutePath);
      sizeBytes = content.length;
    } catch (error) {
      throw new ManifestError('FILE_READ_FAILED', `Cannot read Markdown file: ${name}`, error);
    }

    let parsed;
    try {
      parsed = parseFilename(name);
    } catch (error) {
      warnings.push(`${name}: ${error.message}`);
      parsed = {
        name,
        stem: name.slice(0, -MARKDOWN_EXTENSION.length),
        year: null,
        column: null,
        topic: null,
        publisher: null,
        warnings: [error.message],
      };
    }

    for (const warning of parsed.warnings) {
      warnings.push(`${name}: ${warning}`);
    }

    entries.push({
      path: name,
      name: parsed.name,
      year: parsed.year,
      column: parsed.column,
      topic: parsed.topic,
      publisher: parsed.publisher,
      sizeBytes,
      sha256: createHash('sha256').update(content).digest('hex'),
    });
  }

  return { entries, warnings };
}

export function buildManifest(rootDir) {
  const { entries, warnings } = scanRootMarkdown(rootDir);
  return {
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    counts: {
      totalFiles: entries.length,
      years: Object.keys(countBy(entries, 'year')).length,
      columns: Object.keys(countBy(entries, 'column')).length,
      publishers: Object.keys(countBy(entries, 'publisher')).length,
      unparsedFilenames: entries.filter((entry) => entry.year === null).length,
    },
    byYear: countBy(entries, 'year'),
    byColumn: countBy(entries, 'column'),
    byPublisher: countBy(entries, 'publisher'),
    warnings,
    entries,
  };
}

export function readManifest(manifestPath) {
  let raw;
  try {
    raw = readFileSync(manifestPath, 'utf8');
  } catch (error) {
    throw new ManifestError('MANIFEST_READ_FAILED', `Cannot read manifest: ${manifestPath}`, error);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new ManifestError('MANIFEST_INVALID_JSON', `Manifest is not valid JSON: ${manifestPath}`, error);
  }
}

/**
 * Compare a freshly built manifest against the stored one.
 * Returns a deterministic list of human-readable differences.
 */
export function validateManifest(actual, expected) {
  const differences = [];
  if (!expected || typeof expected !== 'object' || Array.isArray(expected)) {
    return { ok: false, differences: ['stored manifest must be a JSON object'] };
  }
  if (expected.schemaVersion !== SCHEMA_VERSION) {
    differences.push(`schemaVersion: expected ${SCHEMA_VERSION}, got ${String(expected.schemaVersion)}`);
  }
  if (!Array.isArray(expected.entries)) {
    differences.push('stored manifest is missing an entries array');
    return { ok: false, differences };
  }

  const actualPaths = actual.entries.map((e) => e.path);
  const expectedPaths = expected.entries.map((e) => (e && typeof e === 'object' ? e.path : undefined));
  const actualSet = new Set(actualPaths);
  const expectedSet = new Set(expectedPaths);

  for (const path of actualPaths) {
    if (!expectedSet.has(path)) differences.push(`missing entry in manifest: ${path}`);
  }
  for (const path of expectedPaths) {
    if (!actualSet.has(path)) differences.push(`unexpected entry in manifest: ${String(path)}`);
  }

  const expectedByPath = new Map(expected.entries.filter((e) => e && typeof e === 'object').map((e) => [e.path, e]));
  for (const entry of actual.entries) {
    const stored = expectedByPath.get(entry.path);
    if (!stored) continue;
    for (const key of ['name', 'year', 'column', 'topic', 'publisher', 'sizeBytes', 'sha256']) {
      if (entry[key] !== stored[key]) {
        differences.push(`${entry.path}: ${key} mismatch (manifest=${String(stored[key])}, disk=${String(entry[key])})`);
      }
    }
  }

  if (JSON.stringify(actual.counts) !== JSON.stringify(expected.counts)) {
    differences.push('counts do not match disk contents');
  }
  if (JSON.stringify(actual.byYear) !== JSON.stringify(expected.byYear)) {
    differences.push('byYear does not match disk contents');
  }
  if (JSON.stringify(actual.byColumn) !== JSON.stringify(expected.byColumn)) {
    differences.push('byColumn does not match disk contents');
  }
  if (JSON.stringify(actual.byPublisher) !== JSON.stringify(expected.byPublisher)) {
    differences.push('byPublisher does not match disk contents');
  }
  if (JSON.stringify(actual.warnings) !== JSON.stringify(expected.warnings)) {
    differences.push('warnings do not match disk contents');
  }

  return { ok: differences.length === 0, differences };
}

export function writeManifest(manifest, outPath) {
  const target = resolve(outPath);
  const temp = `${target}.tmp`;
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(temp, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    renameSync(temp, target);
  } catch (error) {
    throw new ManifestError('MANIFEST_WRITE_FAILED', `Cannot write manifest: ${target}`, error);
  }
}
