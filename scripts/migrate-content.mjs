#!/usr/bin/env node
import { resolve } from 'node:path';
import { ContentError } from '../src/content/errors.mjs';
import { executeMigration, planMigration } from '../src/content/pipeline/migrate.mjs';

const DEFAULT_ROOT = resolve(import.meta.dirname, '..');

export function parseArgs(argv) {
  const options = { root: DEFAULT_ROOT, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--dry-run':
        options.dryRun = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      case '--root': {
        const value = argv[i + 1];
        if (!value || value.startsWith('--')) {
          throw new ContentError('MISSING_ARGUMENT', `${arg} requires a path value`);
        }
        options.root = resolve(value);
        i += 1;
        break;
      }
      default:
        throw new ContentError('UNKNOWN_ARGUMENT', `Unknown argument: ${arg}`);
    }
  }
  return options;
}
