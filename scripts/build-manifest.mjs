#!/usr/bin/env node
import { resolve } from 'node:path';
import {
  ManifestError,
  buildManifest,
  readManifest,
  validateManifest,
  writeManifest,
} from './lib/manifest-core.mjs';

const DEFAULT_ROOT = resolve(import.meta.dirname, '..');
const DEFAULT_OUT = resolve(DEFAULT_ROOT, 'config/content-manifest.json');

export function parseArgs(argv) {
  const options = {
    root: DEFAULT_ROOT,
    out: DEFAULT_OUT,
    check: false,
    help: false,
  };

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
          throw new ManifestError('MISSING_ARGUMENT', `${arg} requires a path value`);
        }
        options[arg === '--root' ? 'root' : 'out'] = resolve(value);
        i += 1;
        break;
      }
      default:
        throw new ManifestError('UNKNOWN_ARGUMENT', `Unknown argument: ${arg}`);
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
        'Usage: node scripts/build-manifest.mjs [options]',
        '',
        'Options:',
        '  --root <dir>   Root directory to scan (default: repository root)',
        '  --out <file>   Output manifest path (default: config/content-manifest.json)',
        '  --check        Verify the existing manifest matches disk without writing',
        '  -h, --help     Show this help text',
        '',
      ].join('\n'),
    );
    return 0;
  }

  try {
    const actual = buildManifest(options.root);
    if (options.check) {
      const expected = readManifest(options.out);
      const result = validateManifest(actual, expected);
      if (!result.ok) {
        process.stderr.write(`Manifest out of date (${result.differences.length} difference(s)):\n`);
        for (const difference of result.differences.slice(0, 20)) {
          process.stderr.write(`  - ${difference}\n`);
        }
        if (result.differences.length > 20) {
          process.stderr.write(`  ... and ${result.differences.length - 20} more\n`);
        }
        return 1;
      }
      process.stdout.write(`Manifest OK: ${actual.counts.totalFiles} Markdown files verified.\n`);
      return 0;
    }

    writeManifest(actual, options.out);
    process.stdout.write(
      `Manifest written: ${options.out} (${actual.counts.totalFiles} files, ${actual.warnings.length} warning(s))\n`,
    );
    return 0;
  } catch (error) {
    const code = error instanceof ManifestError ? error.code : 'UNEXPECTED_ERROR';
    process.stderr.write(`Error [${code}]: ${error.message}\n`);
    return 2;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  process.exitCode = main();
}
