import { readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ContentError } from '../errors.mjs';
import { isCorpusMarkdown, parseFilename } from '../metadata/filename.mjs';
import { classifyTheme } from '../metadata/theme.mjs';
import { compareStrings } from '../metadata/stats.mjs';

/** Validate a directory and return its sorted dirents. */
export function readDirectory(rootDir, codePrefix = 'ROOT') {
  const root = resolve(rootDir);
  let stat;
  try {
    stat = statSync(root);
  } catch (error) {
    throw new ContentError(`${codePrefix}_NOT_FOUND`, `Cannot access directory: ${root}`, error);
  }
  if (!stat.isDirectory()) {
    throw new ContentError(`${codePrefix}_NOT_DIRECTORY`, `Path is not a directory: ${root}`);
  }
  try {
    return { root, dirents: readdirSync(root, { withFileTypes: true }).sort((a, b) => compareStrings(a.name, b.name)) };
  } catch (error) {
    throw new ContentError(`${codePrefix}_READ_FAILED`, `Cannot read directory: ${root}`, error);
  }
}
