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
