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

/** Index migrated documents under `<root>/content/<year>/<theme>/`. */
export function scanMigratedCatalog(rootDir) {
  const contentDir = join(resolve(rootDir), 'content');
  const { dirents } = readDirectory(contentDir, 'CONTENT_DIR');
  const entries = [];
  const warnings = [];

  for (const yearDirent of dirents) {
    if (!yearDirent.isDirectory()) continue;
    const yearDir = join(contentDir, yearDirent.name);
    const themeDirs = readDirectory(yearDir, 'YEAR_DIR').dirents;
    for (const themeDirent of themeDirs) {
      if (!themeDirent.isDirectory()) continue;
      const themeDir = join(yearDir, themeDirent.name);
      const files = readDirectory(themeDir, 'THEME_DIR').dirents;
      for (const file of files) {
        if (!file.isFile() || !isCorpusMarkdown(file.name)) continue;
        const relativePath = `content/${yearDirent.name}/${themeDirent.name}/${file.name}`;
        let parsed;
        try {
          parsed = parseFilename(file.name);
        } catch (error) {
          warnings.push(`${relativePath}: ${error.message}`);
          parsed = {
            name: file.name,
            stem: file.name.slice(0, -3),
            year: null,
            column: null,
            topic: null,
            publisher: null,
            warnings: [error.message],
          };
        }
        for (const warning of parsed.warnings) {
          warnings.push(`${relativePath}: ${warning}`);
        }
        entries.push({
          path: relativePath,
          name: parsed.name,
          stem: parsed.stem,
          year: parsed.year ?? (yearDirent.name === 'unknown' ? null : yearDirent.name),
          column: parsed.column,
          topic: parsed.topic,
          publisher: parsed.publisher,
          theme: themeDirent.name,
          warnings: [...parsed.warnings],
        });
      }
    }
  }

  entries.sort((a, b) => compareStrings(a.path, b.path));
  return { root: contentDir, entries, warnings };
}
