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
