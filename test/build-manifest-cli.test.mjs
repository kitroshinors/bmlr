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

test('CLI generates and verifies a manifest for a custom root', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bmlr-cli-'));
  try {
    writeFileSync(join(dir, '2026栏目：主题-媒体.md'), 'content');
    const out = join(dir, 'config', 'content-manifest.json');
    const rootArg = ['--root', dir, '--out', out];

    const generated = captureOutput(() => main(rootArg));
    assert.equal(generated.code, 0);
    assert.match(generated.chunks.stdout, /Manifest written/);
    assert.equal(readManifest(out).entries.length, 1);

    const checked = captureOutput(() => main([...rootArg, '--check']));
    assert.equal(checked.code, 0);
    assert.match(checked.chunks.stdout, /Manifest OK: 1 Markdown files verified/);

    writeFileSync(join(dir, '2026栏目：主题-媒体.md'), 'modified content');
    const drifted = captureOutput(() => main([...rootArg, '--check']));
    assert.equal(drifted.code, 1);
    assert.match(drifted.chunks.stderr, /Manifest out of date/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI help returns zero and bad arguments return exit code 2', () => {
  const help = captureOutput(() => main(['--help']));
  assert.equal(help.code, 0);
  assert.match(help.chunks.stdout, /Usage: node scripts\/build-manifest\.mjs/);

  const bad = captureOutput(() => main(['--bogus']));
  assert.equal(bad.code, 2);
  assert.match(bad.chunks.stderr, /Error:/);
});
