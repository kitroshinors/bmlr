import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ContentError, assertSafeSegment } from '../errors.mjs';
import { compareStrings, countBy, distinctCount } from '../metadata/stats.mjs';

/**
 * Derive a deterministic target path for a catalog entry.
 * Unparsed filenames go to `content/<year|unknown>/general`.
 */
export function targetPathFor(entry) {
  const year = entry.year === null || entry.year === undefined ? 'unknown' : assertSafeSegment(String(entry.year), 'INVALID_YEAR');
  const theme = entry.theme === null || entry.theme === undefined ? 'general' : assertSafeSegment(String(entry.theme), 'INVALID_THEME');
  const name = assertSafeSegment(entry.name, 'INVALID_FILENAME');
  return join('content', year, theme, name).split(/[\\/]/).join('/');
}

/** Build a monotonic, deterministic path map from root filenames to migrated paths. */
