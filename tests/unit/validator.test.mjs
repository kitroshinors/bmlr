import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { ValidationError, assertErrorCode, createIssue, formatIssue } from '../../src/errors/index.mjs';
import { validateCorpus, validateDocuments, validateReportSchema } from '../../src/validators/corpus.mjs';
import { IdentityRegistry } from '../../src/validators/identity-registry.mjs';
import {
  buildValidationReport,
  formatReportText,
  readValidationReport,
  writeValidationReport,
} from '../../src/validators/report.mjs';
import { copyFixtureToTemp, readFixture, readFixtureBytes } from '../helpers/fixtures.mjs';

function codes(issues) {
  return issues.map((issue) => issue.code);
}

function validDoc(path, overrides = {}) {
  return {
    path,
    content: `---\ntitle: ${overrides.title ?? '主题A'}\ndate: ${overrides.date ?? '2026-01-01'}\ncolumn: ${overrides.column ?? '甲栏目'}\nkeywords: ${overrides.keywords ?? '词一|词二'}\nsource: ${overrides.source ?? '媒体X'}\n---\n\n正文内容\n`,
  };
}

test('error catalog: createIssue, formatIssue, ValidationError and assertErrorCode', () => {
  assert.throws(() => assertErrorCode('NO_SUCH_CODE'), TypeError);
  const meta = assertErrorCode('DUPLICATE_IDENTITY');
  assert.equal(meta.category, 'corpus');
  assert.equal(meta.severity, 'error');

  const issue = createIssue('MISSING_YEAR_PREFIX', { message: 'Missing year', path: 'a.md', line: 1 });
  assert.equal(issue.severity, 'warning');
  assert.match(formatIssue(issue), /\[WARNING MISSING_YEAR_PREFIX\] a\.md:L1: Missing year/);

  const error = new ValidationError('INVALID_OPTION', 'bad option', { field: 'minYear', context: { value: -1 } });
  assert.equal(error.toJSON().code, 'INVALID_OPTION');
  assert.equal(error.toJSON().field, 'minYear');
  assert.equal(error.issues.length, 1);
});
