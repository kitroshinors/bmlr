import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { main, parseArgs } from '../scripts/build-manifest.mjs';
import { readManifest } from '../scripts/lib/manifest-core.mjs';

function captureOutput(fn) {
  const chunks = { stdout: '', stderr: '' };
  const originalWrite = {
    stdout: process.stdout.write.bind(process.stdout),
    stderr: process.stderr.write.bind(process.stderr),
  };
  process.stdout.write = (chunk) => {
    chunks.stdout += String(chunk);
    return true;
  };
  process.stderr.write = (chunk) => {
    chunks.stderr += String(chunk);
    return true;
  };
  try {
    return { code: fn(), chunks };
  } finally {
    process.stdout.write = originalWrite.stdout;
    process.stderr.write = originalWrite.stderr;
  }
}

test('parseArgs applies defaults and parses options', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.check, false);
  assert.equal(defaults.help, false);
  assert.match(defaults.root, /bmlr$/);

  const parsed = parseArgs(['--root', '.', '--out', 'config/content-manifest.json', '--check']);
  assert.equal(parsed.check, true);
  assert.equal(parsed.out, parsed.root ? join(parsed.root, 'config/content-manifest.json') : '');
});

test('parseArgs rejects unknown and incomplete options', () => {
  assert.equal(parseArgs(['--help']).help, true);
  assert.throws(() => parseArgs(['--unknown']), /Unknown argument/);
  assert.throws(() => parseArgs(['--root']), /requires a path value/);
  assert.throws(() => parseArgs(['--out', '--check']), /requires a path value/);
});
