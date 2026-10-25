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
export function buildPathMap(entries) {
  const sorted = [...entries].sort((a, b) => compareStrings(a.path, b.path));
  const paths = new Set();
  const mappings = [];
  for (const entry of sorted) {
    const target = targetPathFor(entry);
    if (paths.has(target)) {
      throw new ContentError('DUPLICATE_TARGET', `Conflicting migration target: ${target}`);
    }
    paths.add(target);
    mappings.push({ from: entry.path, to: target });
  }
  return {
    version: 1,
    generatedFor: 'content/2026',
    count: mappings.length,
    mappings,
  };
}

export function readPathMap(rootDir) {
  const path = join(rootDir, 'content', 'path-map.json');
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (error) {
    throw new ContentError('PATH_MAP_READ_FAILED', `Cannot read path map: ${path}`, error);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new ContentError('PATH_MAP_INVALID_JSON', `Path map is not valid JSON: ${path}`, error);
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.mappings)) {
    throw new ContentError('PATH_MAP_INVALID_SHAPE', 'Path map must be an object with a mappings array');
  }
  return parsed;
}

/** Validate a path map against the current catalog; returns all differences. */
