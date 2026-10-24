#!/usr/bin/env node
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ContentError } from '../src/content/errors.mjs';
import { buildContentManifest, verifyMigration } from '../src/content/pipeline/migrate.mjs';
import { readPathMap } from '../src/content/links/path-map.mjs';
import { readManifest } from './lib/manifest-core.mjs';

const DEFAULT_ROOT = resolve(import.meta.dirname, '..');
const DEFAULT_OUT = resolve(DEFAULT_ROOT, 'config/content-index.json');

export function parseArgs(argv) {
  const options = { root: DEFAULT_ROOT, out: DEFAULT_OUT, check: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--check':
        options.check = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '--root':
      case '--out': {
        const value = argv[i + 1];
        if (!value || value.startsWith('--')) {
          throw new ContentError('MISSING_ARGUMENT', `${arg} requires a path value`);
        }
        options[arg === '--root' ? 'root' : 'out'] = resolve(value);
        i += 1;
        break;
      }
      default:
        throw new ContentError('UNKNOWN_ARGUMENT', `Unknown argument: ${arg}`);
    }
  }
  return options;
}

function writeJsonAtomic(target, value) {
  const resolved = resolve(target);
  const temp = `${resolved}.tmp`;
  try {
    mkdirSync(dirname(resolved), { recursive: true });
    writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    renameSync(temp, resolved);
  } catch (error) {
    throw new ContentError('INDEX_WRITE_FAILED', `Cannot write content index: ${resolved}`, error);
  }
}

