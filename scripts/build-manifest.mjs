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

