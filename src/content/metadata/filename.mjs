import { sep } from 'node:path';
import { ContentError } from '../errors.mjs';

export const MARKDOWN_EXTENSION = '.md';
export const FILENAME_PATTERN = /^(?:(?<year>\d{4}))?(?<column>[^：]+)：(?<body>.+)\.md$/u;

/** Root-level project documents that are tooling metadata, not corpus content. */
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

/**
 * Parse a corpus Markdown filename of the form
 * `<year><column>：<topic>-<publisher>.md`.
 *
 * Defensive by design: unknown shapes never throw, they produce `null`
 * fields plus warnings so indexing can report anomalies instead of crashing.
 */
export function parseFilename(name) {
  if (typeof name !== 'string' || name.length === 0) {
    throw new ContentError('INVALID_FILENAME', 'Filename must be a non-empty string');
  }
  if (name.includes('/') || name.includes(sep) || name.includes('\\') || name.includes('\0')) {
    throw new ContentError('INVALID_FILENAME', `Filename must not contain path separators: ${name}`);
  }
  if (!name.toLowerCase().endsWith(MARKDOWN_EXTENSION)) {
    throw new ContentError('INVALID_EXTENSION', `Expected a ${MARKDOWN_EXTENSION} file: ${name}`);
  }

  const stem = name.slice(0, -MARKDOWN_EXTENSION.length);
  const warnings = [];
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

  if (trimmedColumn.length === 0) warnings.push('empty column segment');
  if (topic.length === 0) warnings.push('empty topic segment');
  if (publisher === null || publisher.length === 0) warnings.push('missing publisher segment');
  if (dashIndex === 0) warnings.push('topic starts with a hyphen');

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
