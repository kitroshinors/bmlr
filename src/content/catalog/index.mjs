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

/** Index root-level corpus Markdown documents only (no directories or symlinks). */
export function scanRootCatalog(rootDir) {
  const { root, dirents } = readDirectory(rootDir, 'ROOT');
  const entries = [];
  const warnings = [];

  for (const dirent of dirents) {
    if (!dirent.isFile() || !isCorpusMarkdown(dirent.name)) continue;
    const absolutePath = join(root, dirent.name);
    let parsed;
    try {
      parsed = parseFilename(dirent.name);
    } catch (error) {
      warnings.push(`${dirent.name}: ${error.message}`);
      parsed = {
        name: dirent.name,
        stem: dirent.name.slice(0, -3),
        year: null,
        column: null,
        topic: null,
        publisher: null,
        warnings: [error.message],
      };
    }
    for (const warning of parsed.warnings) {
      warnings.push(`${dirent.name}: ${warning}`);
    }
    entries.push({
      path: dirent.name,
      name: parsed.name,
      stem: parsed.stem,
      year: parsed.year,
      column: parsed.column,
      topic: parsed.topic,
      publisher: parsed.publisher,
      theme: classifyTheme(parsed.column, parsed.topic),
      warnings: [...parsed.warnings],
    });
  }

  return { root, entries, warnings };
}
