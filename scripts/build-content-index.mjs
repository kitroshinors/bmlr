#!/usr/bin/env node
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ContentError } from '../src/content/errors.mjs';
import { buildContentManifest, verifyMigration } from '../src/content/pipeline/migrate.mjs';
import { readPathMap } from '../src/content/links/path-map.mjs';
import { readManifest } from './lib/manifest-core.mjs';

const DEFAULT_ROOT = resolve(import.meta.dirname, '..');
const DEFAULT_OUT = resolve(DEFAULT_ROOT, 'config/content-index.json');

