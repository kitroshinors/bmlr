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
        'Usage: node scripts/migrate-content.mjs [options]',
        '',
        'Options:',
        '  --root <dir>   Repository root to migrate (default: repository root)',
        '  --dry-run      Print the migration plan without modifying files',
        '  -h, --help     Show this help text',
        '',
      ].join('\n'),
    );
    return 0;
  }
  try {
    const result = options.dryRun ? planMigration(options.root) : executeMigration(options.root);
    process.stdout.write(
      `Migration ${options.dryRun ? 'plan' : 'complete'}: ${result.operations.length} file(s), ${options.dryRun ? '0' : String(result.pathMap.mappings.length)} mapping(s), ${result.warnings.length} warning(s)\n`,
    );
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
