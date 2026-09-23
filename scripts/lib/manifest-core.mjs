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
