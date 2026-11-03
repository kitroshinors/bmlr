import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import { ValidationError, createIssue } from '../../errors/index.mjs';
import { assertWritablePath } from './paths.mjs';

/**
 * Write a file atomically via a unique temporary sibling and rename.
 * On any failure the temp file is removed; if cleanup itself fails, a warning
 * diagnostic is attached to the thrown ValidationError so callers can report
 * the leftover temp path for manual recovery.
 */
