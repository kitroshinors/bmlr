import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  SEVERITY,
  ValidationError,
  createIssue,
  formatIssue,
} from '../errors/index.mjs';

export const REPORT_SCHEMA_VERSION = 1;

function summarizeIssues(issues) {
  const byCode = {};
  const bySeverity = { error: 0, warning: 0, info: 0 };
  for (const issue of issues) {
    byCode[issue.code] = (byCode[issue.code] ?? 0) + 1;
    bySeverity[issue.severity] = (bySeverity[issue.severity] ?? 0) + 1;
  }
  return { byCode, bySeverity };
}

/**
 * Build a deterministic, machine-readable validation report.
 */
export function buildValidationReport(results, options = {}) {
  const schemaVersion = options.schemaVersion ?? REPORT_SCHEMA_VERSION;
  const issues = [];
  const files = [];

  for (const result of results) {
    const file = {
      path: result.path ?? null,
      ok: result.ok ?? result.issues.every((issue) => issue.severity !== SEVERITY.ERROR),
      encoding: result.encoding ?? null,
      byteLength: result.byteLength ?? null,
      identityKey: result.identityKey ?? null,
      metadata: result.metadata ?? null,
      filename: result.filename
        ? {
            year: result.filename.year,
            column: result.filename.column,
            topic: result.filename.topic,
            publisher: result.filename.publisher,
          }
        : null,
      issues: result.issues ?? [],
    };
    files.push(file);
    issues.push(...file.issues);
  }

  files.sort((a, b) => String(a.path ?? '').localeCompare(String(b.path ?? ''), 'en'));
  issues.sort((a, b) => {
    const pathDiff = String(a.path ?? '').localeCompare(String(b.path ?? ''), 'en');
    if (pathDiff !== 0) return pathDiff;
    const codeDiff = a.code.localeCompare(b.code, 'en');
    if (codeDiff !== 0) return codeDiff;
    return (a.line ?? 0) - (b.line ?? 0);
  });

  const summary = {
    totalFiles: files.length,
    validFiles: files.filter((file) => file.ok).length,
    invalidFiles: files.filter((file) => !file.ok).length,
    totalIssues: issues.length,
    ...summarizeIssues(issues),
  };

  return {
    schemaVersion,
    generatedBy: options.generatedBy ?? 'src/validators/corpus.mjs',
    root: options.root ?? null,
    summary,
    files,
    issues,
  };
}

export function formatReportText(report, limit = 50) {
  const lines = [
    `Validation: ${report.summary.validFiles}/${report.summary.totalFiles} files valid, ` +
      `${report.summary.bySeverity.error} error(s), ${report.summary.bySeverity.warning} warning(s)`,
  ];
  for (const issue of report.issues.slice(0, limit)) {
    lines.push(`  ${formatIssue(issue)}`);
  }
  if (report.issues.length > limit) {
    lines.push(`  ... and ${report.issues.length - limit} more diagnostic(s)`);
  }
  return lines.join('\n');
}

export function writeValidationReport(report, outPath) {
  const target = resolve(outPath);
  try {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(`${target}.tmp`, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    renameSync(`${target}.tmp`, target);
  } catch (error) {
    throw new ValidationError('REPORT_WRITE_FAILED', `Cannot write validation report: ${target}`, {
      path: target,
      cause: error,
    });
  }
  return target;
}

export function readValidationReport(reportPath) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(resolve(reportPath), 'utf8'));
  } catch (error) {
    throw new ValidationError('FILE_READ_FAILED', `Cannot read validation report: ${reportPath}`, {
      path: reportPath,
      cause: error,
    });
  }
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== REPORT_SCHEMA_VERSION || !Array.isArray(raw.files)) {
    throw new ValidationError('INVALID_OPTION', `Unsupported validation report format: ${reportPath}`, {
      path: reportPath,
    });
  }
  return raw;
}
