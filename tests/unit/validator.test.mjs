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

test('validateDocuments verifies valid corpus and detects duplicate titles', () => {
  const valid = validateDocuments([
    validDoc('2026甲栏目：主题A-媒体X.md'),
    validDoc('2026乙栏目：主题B-媒体Y.md', { title: '主题B', column: '乙栏目', source: '媒体Y' }),
  ]);
  assert.equal(valid.summary.validFiles, 2);
  assert.equal(valid.summary.bySeverity.error, 0);

  assert.deepEqual(readFixture('duplicate-titles', '2026甲栏目：重复标题-媒体X.md').includes('title: 重复标题'), true);
  const docs = ['2026甲栏目：重复标题-媒体X.md', '2026甲栏目：重复标题-媒体Y.md'].map((name) => ({
    path: name,
    content: readFixture('duplicate-titles', name),
  }));
  const report = validateDocuments(docs);
  assert.equal(report.summary.invalidFiles, 2);
  assert.ok(codes(report.issues).includes('DUPLICATE_IDENTITY'));
  assert.equal(report.issues.find((issue) => issue.code === 'DUPLICATE_IDENTITY').context.firstPath, docs[0].path);

  const noDupCheck = validateDocuments(docs, { checkDuplicates: false });
  assert.equal(noDupCheck.summary.byCode.DUPLICATE_IDENTITY, undefined);
});

test('validateCorpus processes checked-in fixtures for duplicate titles, empty files and BOM', () => {
  const dupDir = copyFixtureToTemp('duplicate-titles');
  const emptyDir = copyFixtureToTemp('empty-file');
  const bomDir = copyFixtureToTemp('bom');
  const invalidDir = copyFixtureToTemp('invalid-filenames');
  try {
    const dupReport = validateCorpus(dupDir);
    assert.equal(dupReport.summary.totalFiles, 3);
    assert.ok(dupReport.summary.byCode.DUPLICATE_IDENTITY >= 2);

    assert.throws(
      () => validateCorpus(dupDir, { strict: true }),
      (err) => err instanceof ValidationError && err.code === 'DUPLICATE_IDENTITY',
    );

    const emptyReport = validateCorpus(emptyDir);
    assert.equal(emptyReport.summary.invalidFiles, 1);
    assert.ok(codes(emptyReport.issues).includes('EMPTY_FILE'));

    const bomReport = validateCorpus(bomDir);
    assert.equal(bomReport.summary.validFiles, 1);
    assert.equal(bomReport.files[0].encoding, 'utf-8');

    const invalidReport = validateCorpus(invalidDir);
    assert.equal(invalidReport.summary.totalFiles, 2);
    assert.ok(codes(invalidReport.issues).includes('FILENAME_PATTERN_MISMATCH'));
    assert.ok(codes(invalidReport.issues).includes('EMPTY_PUBLISHER'));

    const bomBytes = readFixtureBytes('bom', '2026BOM栏目：带BOM内容-媒体X.md');
    assert.equal(bomBytes[0], 0xef);
  } finally {
    for (const dir of [dupDir, emptyDir, bomDir, invalidDir]) rmSync(dir, { recursive: true, force: true });
  }
});

test('validateCorpus rejects missing or non-directory roots', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bmlr-validator-'));
  try {
    assert.throws(
      () => validateCorpus(join(dir, 'missing')),
      (err) => err instanceof ValidationError && err.code === 'ROOT_NOT_FOUND',
    );
    const file = join(dir, 'file.md');
    writeFileSync(file, 'content');
    assert.throws(
      () => validateCorpus(file),
      (err) => err instanceof ValidationError && err.code === 'ROOT_NOT_DIRECTORY',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildValidationReport sorts deterministically and formatReportText truncates', () => {
  const results = [
    { path: 'b.md', ok: true, issues: [], metadata: null, filename: null },
    { path: 'a.md', ok: false, issues: [createIssue('INVALID_DATE', { message: 'bad', line: 2 })] },
  ];
  const report = buildValidationReport(results, { root: '/tmp/corpus' });
  assert.deepEqual(report.files.map((f) => f.path), ['a.md', 'b.md']);
  assert.equal(report.summary.validFiles, 1);
  assert.equal(report.summary.invalidFiles, 1);
  assert.equal(report.summary.bySeverity.error, 1);
  assert.equal(report.generatedBy, 'src/validators/corpus.mjs');
  assert.match(formatReportText(report), /Validation: 1\/2 files valid/);
  assert.match(formatReportText(report, 0), /\.\.\. and 1 more diagnostic/);
  assert.deepEqual(validateReportSchema(report), []);
});

test('validateReportSchema and readValidationReport reject malformed reports', () => {
  assert.equal(validateReportSchema(null)[0].code, 'INVALID_OPTION');
  assert.equal(validateReportSchema({ schemaVersion: 2, files: [], issues: [] }).length, 1);
  assert.equal(validateReportSchema({ schemaVersion: 1, files: {}, issues: [] }).length, 1);
  assert.equal(validateReportSchema({ schemaVersion: 1, files: [], issues: null }).length, 1);

  const dir = mkdtempSync(join(tmpdir(), 'bmlr-report-'));
  try {
    const out = join(dir, 'report.json');
    writeFileSync(out, '{bad json');
    assert.throws(
      () => readValidationReport(out),
      (err) => err instanceof ValidationError && err.code === 'FILE_READ_FAILED',
    );
    writeFileSync(out, JSON.stringify({ schemaVersion: 99, files: [] }));
    assert.throws(
      () => readValidationReport(out),
      (err) => err instanceof ValidationError && err.code === 'INVALID_OPTION',
    );

    const report = buildValidationReport([]);
    assert.equal(writeValidationReport(report, out), out);
    assert.deepEqual(readValidationReport(out), report);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  assert.ok(fixturePath('duplicate-titles'));
});
