import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, renameSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

export const SCHEMA_VERSION = 1;
export const GENERATOR = 'scripts/build-manifest.mjs';
export const MARKDOWN_EXTENSION = '.md';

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
