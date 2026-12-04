import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ERROR_CODES, ValidationError, createIssue } from '../errors/index.mjs';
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

/**
 * Validate every Markdown document in `rootDir` and return a deterministic
 * machine-readable report. When `strict` is true, fatal ValidationError is
 * raised if any error-severity issue exists.
 */
export function validateCorpus(rootDir, options = {}) {
  const { root, names } = listCorpusFiles(rootDir);
  const registry = new IdentityRegistry();
  const results = [];

  for (const name of names) {
    let bytes;
    try {
      bytes = readFileSync(join(root, name));
    } catch (error) {
      throw new ValidationError('FILE_READ_FAILED', `Cannot read Markdown file: ${name}`, {
        path: name,
        cause: error,
      });
    }
    results.push(parseDocument(bytes, { ...options, path: name, fromFile: false }));
  }

  registerDocumentIssues(results, registry, options);
  const report = buildValidationReport(results, { ...options, root });

  if (options.strict && report.summary.bySeverity.error > 0) {
    const firstError = report.issues.find((issue) => issue.severity === 'error');
    throw new ValidationError(firstError.code, formatFirstError(report), {
      path: firstError.path,
      field: firstError.field,
      issues: report.issues.filter((issue) => issue.severity === 'error'),
      context: { root, summary: report.summary },
    });
  }
  return report;
}

function formatFirstError(report) {
  const first = report.issues.find((issue) => issue.severity === 'error');
  return `Validation failed for ${report.summary.bySeverity.error} diagnostic(s); first: ${first.path ?? '<unknown>'} [${first.code}] ${first.message}`;
}

/** Validate an in-memory list of documents (used by unit tests and pipelines). */
export function validateDocuments(documents, options = {}) {
  const results = documents.map((doc) => parseDocument(doc.content ?? doc.bytes ?? doc.text, {
    ...options,
    path: doc.path,
    filename: doc.filename ?? doc.path,
    fromFile: false,
  }));
  const registry = new IdentityRegistry();
  registerDocumentIssues(results, registry, options);
  return buildValidationReport(results, options);
}

export function validateReportSchema(report) {
  const errors = [];
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    return [createIssue('INVALID_OPTION', { message: 'Report must be a JSON object' })];
  }
  if (report.schemaVersion !== 1) {
    errors.push(createIssue('INVALID_OPTION', { message: `Unsupported report schemaVersion: ${String(report.schemaVersion)}` }));
  }
  if (!Array.isArray(report.files)) {
    errors.push(createIssue('INVALID_OPTION', { message: 'Report is missing a files array' }));
  }
  if (!Array.isArray(report.issues)) {
    errors.push(createIssue('INVALID_OPTION', { message: 'Report is missing an issues array' }));
  }
  const allowedCodes = new Set(ERROR_CODES);
  for (const issue of report.issues) {
    if (issue && typeof issue.code === 'string' && !allowedCodes.has(issue.code)) {
      errors.push(createIssue('INVALID_OPTION', {
        message: `Unknown issue code in report: ${issue.code}`,
      }));
    }
  }
  return errors;
}

export { buildValidationReport } from './report.mjs';
export { IdentityRegistry } from './identity-registry.mjs';
