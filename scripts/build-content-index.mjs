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

export function main(argv = process.argv.slice(2)) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`Error: ${error.message}\n`);
    return 2;
  }
  if (options.help) {
    process.stdout.write(
      [
        'Usage: node scripts/build-content-index.mjs [options]',
        '',
        'Options:',
        '  --root <dir>   Content root directory (default: repository root)',
        '  --out <file>   Output index path (default: config/content-index.json)',
        '  --check        Verify stored index against content/ without writing',
        '  -h, --help     Show this help text',
        '',
      ].join('\n'),
    );
    return 0;
  }
  try {
    const pathMap = readPathMap(options.root);
    const index = buildContentManifest(options.root, pathMap);
    if (options.check) {
      let stored = null;
      try {
        stored = readManifest(options.out);
      } catch {
        stored = null;
      }
      const result = verifyMigration(options.root, stored);
      if (!result.ok || JSON.stringify(stored) !== JSON.stringify(index)) {
        process.stderr.write(`Content index out of date (${result.differences.length} difference(s)):\n`);
        for (const difference of result.differences.slice(0, 20)) {
          process.stderr.write(`  - ${difference}\n`);
        }
        return 1;
      }
      process.stdout.write(`Content index OK: ${index.totalFiles} files verified.\n`);
      return 0;
    }
    writeJsonAtomic(options.out, index);
    process.stdout.write(`Content index written: ${resolve(options.out)} (${index.totalFiles} files)\n`);
    return 0;
  } catch (error) {
    const code = error instanceof ContentError ? error.code : 'UNEXPECTED_ERROR';
    process.stderr.write(`Error [${code}]: ${error.message}\n`);
    return 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  process.exitCode = main();
}
