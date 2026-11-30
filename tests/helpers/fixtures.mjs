import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FIXTURES_DIR = resolve(HERE, '..', 'fixtures');

/** Absolute path to a checked-in fixture file or directory. */
export function fixturePath(...segments) {
  return resolve(FIXTURES_DIR, ...segments);
}

/** Read a checked-in fixture as a UTF-8 string. */
export function readFixture(...segments) {
  return readFileSync(fixturePath(...segments), 'utf8');
}

/** Read a checked-in fixture as raw bytes (preserves BOM / invalid UTF-8). */
export function readFixtureBytes(...segments) {
  return readFileSync(fixturePath(...segments));
}

/**
 * Copy a fixture directory into an isolated temporary workspace so tests can
 * mutate files without touching checked-in samples.
 */
export function copyFixtureToTemp(fixtureName, prefix = 'bmlr-fixture-') {
  const source = fixturePath(fixtureName);
  const target = mkdtempSync(join(tmpdir(), prefix));
  copyTree(source, target);
  return target;
}

function copyTree(source, target) {
  mkdirSync(target, { recursive: true });
  for (const dirent of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, dirent.name);
    const to = join(target, dirent.name);
    if (dirent.isDirectory()) copyTree(from, to);
    else if (dirent.isFile()) writeFileSync(to, readFileSync(from));
  }
}

/** Create an empty temporary workspace with automatic cleanup handle. */
export function createTempWorkspace(prefix = 'bmlr-unit-') {
  const path = mkdtempSync(join(tmpdir(), prefix));
  return {
    path,
    write(relativePath, content) {
      const absolute = join(path, relativePath);
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, content);
      return absolute;
    },
    cleanup() {
      rmSync(path, { recursive: true, force: true });
    },
  };
}

/** Capture stdout/stderr from a synchronous CLI entry point. */
export function captureOutput(fn) {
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
