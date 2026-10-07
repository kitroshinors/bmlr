import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  ManifestError,
  SCHEMA_VERSION,
  buildManifest,
  parseFilename,
  readManifest,
  validateManifest,
  writeManifest,
} from '../scripts/lib/manifest-core.mjs';

function makeTempDir() {
  return mkdtempSync(join(tmpdir(), 'bmlr-manifest-'));
}

test('parseFilename extracts all segments from a standard corpus filename', () => {
  const result = parseFilename('2026一分钟专栏：500万正规彩票官网-芒果解密.md');
  assert.deepEqual(result, {
    name: '2026一分钟专栏：500万正规彩票官网-芒果解密.md',
    stem: '2026一分钟专栏：500万正规彩票官网-芒果解密',
    year: '2026',
    column: '一分钟专栏',
    topic: '500万正规彩票官网',
    publisher: '芒果解密',
    warnings: [],
  });
});

test('parseFilename handles topics containing hyphens by splitting on the last hyphen', () => {
  const result = parseFilename('2026答疑要点：55世纪-welcome-腾讯慧眼.md');
  assert.equal(result.year, '2026');
  assert.equal(result.column, '答疑要点');
  assert.equal(result.topic, '55世纪-welcome');
  assert.equal(result.publisher, '腾讯慧眼');
  assert.deepEqual(result.warnings, []);
});

test('parseFilename accepts a missing year prefix but records a warning', () => {
  const result = parseFilename('一分钟分享：welcome彩票官方网站最新版本亮点-顺丰读报.md');
  assert.equal(result.year, null);
  assert.equal(result.column, '一分钟分享');
  assert.equal(result.topic, 'welcome彩票官方网站最新版本亮点');
  assert.equal(result.publisher, '顺丰读报');
  assert.deepEqual(result.warnings, ['missing 4-digit year prefix']);
});

test('parseFilename flags malformed names without throwing', () => {
  const result = parseFilename('2026无分隔符文件名.md');
  assert.equal(result.year, null);
  assert.equal(result.column, null);
  assert.equal(result.topic, null);
  assert.equal(result.publisher, null);
  assert.equal(result.warnings.length, 1);
});

test('parseFilename rejects invalid inputs and path separators', () => {
  assert.throws(() => parseFilename(''), (err) => err instanceof ManifestError && err.code === 'INVALID_FILENAME');
  assert.throws(
    () => parseFilename('dir/file.md'),
    (err) => err instanceof ManifestError && err.code === 'INVALID_FILENAME',
  );
  assert.throws(
    () => parseFilename('notes.txt'),
    (err) => err instanceof ManifestError && err.code === 'INVALID_EXTENSION',
  );
});
