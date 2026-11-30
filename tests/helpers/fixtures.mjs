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
