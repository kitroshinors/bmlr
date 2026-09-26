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
