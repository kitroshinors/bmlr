#!/usr/bin/env node
import { resolve } from 'node:path';
import { ContentError } from '../src/content/errors.mjs';
import { executeMigration, planMigration } from '../src/content/pipeline/migrate.mjs';

const DEFAULT_ROOT = resolve(import.meta.dirname, '..');

