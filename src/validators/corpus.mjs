import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ValidationError, createIssue } from '../errors/index.mjs';
import { compareStrings } from '../content/metadata/stats.mjs';
import { parseDocument } from '../core/parser/index.mjs';
import { IdentityRegistry } from './identity-registry.mjs';
import { buildValidationReport } from './report.mjs';

function listCorpusFiles(rootDir) {
  const root = resolve(rootDir);
  let stat;
  try {
    stat = statSync(root);
  } catch (error) {
    throw new ValidationError('ROOT_NOT_FOUND', `Cannot access directory: ${root}`, {
      path: root,
      cause: error,
    });
  }
  if (!stat.isDirectory()) {
    throw new ValidationError('ROOT_NOT_DIRECTORY', `Path is not a directory: ${root}`, { path: root });
  }
  let dirents;
  try {
    dirents = readdirSync(root, { withFileTypes: true });
  } catch (error) {
    throw new ValidationError('ROOT_READ_FAILED', `Cannot read directory: ${root}`, {
      path: root,
      cause: error,
    });
  }
  return {
    root,
    names: dirents
      .filter((dirent) => dirent.isFile() && dirent.name.toLowerCase().endsWith('.md'))
      .map((dirent) => dirent.name)
      .sort(compareStrings),
  };
}

function registerDocumentIssues(results, registry, options) {
  if (options.checkDuplicates === false) return;
  for (const result of results) {
    const issues = registry.registerDocument(result);
    if (issues.length > 0) {
      result.issues.push(...issues);
      result.errors.push(...issues);
      result.ok = false;
    }
  }
}
