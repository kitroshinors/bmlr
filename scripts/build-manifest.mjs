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
