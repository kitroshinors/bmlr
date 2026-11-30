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

test('IdentityRegistry detects duplicate identities and duplicate normalized filenames', () => {
  const registry = new IdentityRegistry();
  assert.deepEqual(registry.register('2026|甲栏目|主题A|媒体X', 'a.md'), []);
  assert.equal(registry.size, 1);

  const dupIdentity = registry.register('2026｜甲栏目｜主题Ａ｜媒体X', 'b.md');
  assert.equal(dupIdentity.length, 1);
  assert.equal(dupIdentity[0].code, 'DUPLICATE_IDENTITY');
  assert.equal(dupIdentity[0].context.firstPath, 'a.md');
  assert.equal(registry.size, 1);

  assert.deepEqual(registry.register('', 'blank.md'), []);
  assert.deepEqual(registry.register('2026|甲栏目|主题B|媒体Y', 'c.md', { filename: 'C.MD' }), []);
  const dupFilename = registry.register('2026|甲栏目|主题C|媒体Z', 'd.md', { filename: 'c.md' });
  assert.equal(dupFilename[0].code, 'DUPLICATE_FILENAME');
});

test('IdentityRegistry.registerDocument uses metadata and identityKey fallback', () => {
  const registry = new IdentityRegistry();
  assert.deepEqual(registry.registerDocument({ identityKey: '2026|甲栏目|主题A|媒体X', path: 'a.md' }), []);
  const issues = registry.registerDocument({
    path: 'b.md',
    metadata: { date: '2026-01-01', column: '甲栏目', title: '主题A', source: '媒体X' },
  });
  assert.equal(issues[0].code, 'DUPLICATE_IDENTITY');

  const byFilename = registry.registerDocument({
    path: 'c.md',
    filename: { filename: 'A.MD' },
    identityKey: 'unique-key',
  });
  assert.equal(byFilename.length, 1);
  assert.equal(byFilename[0].code, 'DUPLICATE_FILENAME');
});
