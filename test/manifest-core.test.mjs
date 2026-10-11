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

test('buildManifest scans only root Markdown files, computes hashes and aggregates', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, '2026甲栏目：主题A-媒体X.md'), 'alpha');
    writeFileSync(join(dir, '2026乙栏目：主题B-媒体Y.md'), 'beta');
    writeFileSync(join(dir, 'ignore.txt'), 'not markdown');
    mkdirSync(join(dir, 'subdir'));
    writeFileSync(join(dir, 'subdir', '2026丙栏目：主题C-媒体Z.md'), 'nested');
    if (process.platform !== 'win32') {
      symlinkSync(join(dir, '2026甲栏目：主题A-媒体X.md'), join(dir, '2026链接：主题-媒体.md'));
    }

    const manifest = buildManifest(dir);
    assert.equal(manifest.schemaVersion, SCHEMA_VERSION);
    assert.equal(manifest.counts.totalFiles, 2);
    assert.equal(manifest.counts.unparsedFilenames, 0);
    assert.deepEqual(manifest.byYear, { '2026': 2 });
    assert.deepEqual(manifest.byColumn, { 甲栏目: 1, 乙栏目: 1 });
    assert.deepEqual(manifest.byPublisher, { 媒体X: 1, 媒体Y: 1 });
    assert.deepEqual(manifest.warnings, []);
    const alpha = manifest.entries.find((entry) => entry.topic === '主题A');
    const beta = manifest.entries.find((entry) => entry.topic === '主题B');
    assert.equal(alpha.sizeBytes, 5);
    assert.match(alpha.sha256, /^[a-f0-9]{64}$/);
    assert.equal(beta.sizeBytes, 4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildManifest reports warnings for unparsable filenames and missing root', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, '无格式.md'), 'x');
    const manifest = buildManifest(dir);
    assert.equal(manifest.counts.unparsedFilenames, 1);
    assert.equal(manifest.warnings.length, 1);
    assert.match(manifest.warnings[0], /无格式\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  assert.throws(
    () => buildManifest(join(dir, 'missing')),
    (err) => err instanceof ManifestError && err.code === 'ROOT_NOT_FOUND',
  );
});

test('writeManifest and readManifest round-trip valid JSON', () => {
  const dir = makeTempDir();
  try {
    const out = join(dir, 'config', 'content-manifest.json');
    const manifest = buildManifest(dir);
    writeManifest(manifest, out);
    assert.deepEqual(readManifest(out), manifest);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateManifest detects drift in files, hashes and metadata', () => {
  const dir = makeTempDir();
  try {
    writeFileSync(join(dir, '2026甲栏目：主题A-媒体X.md'), 'alpha');
    const actual = buildManifest(dir);
    assert.equal(validateManifest(actual, actual).ok, true);

    writeFileSync(join(dir, '2026甲栏目：主题A-媒体X.md'), 'changed');
    const drifted = buildManifest(dir);
    const result = validateManifest(drifted, actual);
    assert.equal(result.ok, false);
    assert.ok(result.differences.some((d) => d.includes('sha256 mismatch')));

    writeFileSync(join(dir, '2026新栏目：主题B-媒体Y.md'), 'beta');
    const added = buildManifest(dir);
    const addedResult = validateManifest(added, actual);
    assert.equal(addedResult.ok, false);
    assert.ok(addedResult.differences.some((d) => d.includes('missing entry in manifest')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validateManifest rejects invalid stored manifest objects', () => {
  const result = validateManifest({ entries: [], counts: {}, byYear: {}, byColumn: {}, byPublisher: {}, warnings: [] }, []);
  assert.equal(result.ok, false);
  assert.match(result.differences[0], /JSON object/);
});

test('readManifest reports invalid JSON with a typed error', () => {
  const dir = makeTempDir();
  try {
    const out = join(dir, 'bad.json');
    writeFileSync(out, '{not json');
    assert.throws(() => readManifest(out), (err) => err instanceof ManifestError && err.code === 'MANIFEST_INVALID_JSON');
    assert.throws(
      () => readManifest(join(dir, 'absent.json')),
      (err) => err instanceof ManifestError && err.code === 'MANIFEST_READ_FAILED',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
