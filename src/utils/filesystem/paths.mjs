import { resolve, sep, isAbsolute } from 'node:path';
import { createIssue, ValidationError } from '../../errors/index.mjs';

export const MAX_PATH_LENGTH = 240;
export const MAX_FILENAME_BYTES = 255;
const ILLEGAL_WINDOWS_CHARS = /[<>:"|?*\u0000-\u001f\u007f]/u;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu;

/**
 * Validate a single path segment (file or directory name).
 * Returns a list of diagnostics rather than throwing so callers can isolate
 * an individual document failure.
 */
export function inspectPathSegment(segment, label = 'path segment') {
  const issues = [];
  if (typeof segment !== 'string' || segment.length === 0) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', { message: `${label} must be a non-empty string` }));
    return issues;
  }
  if (segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\') || segment.includes('\0')) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', {
      message: `${label} contains path separators or dot segments`,
      context: { segment },
    }));
    return issues;
  }
  const invalid = [...segment.matchAll(ILLEGAL_WINDOWS_CHARS)].map((match) => match[0]);
  if (invalid.length > 0) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', {
      message: `${label} contains illegal characters: ${[...new Set(invalid)].join(' ')}`,
      context: { characters: [...new Set(invalid)] },
    }));
  }
  if (WINDOWS_RESERVED.test(segment)) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', {
      message: `${label} uses a reserved device name`,
      context: { segment },
    }));
  }
  if (segment.endsWith(' ') || segment.endsWith('.')) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', {
      message: `${label} must not end with a space or dot`,
      context: { segment },
    }));
  }
  if (Buffer.byteLength(segment, 'utf8') > MAX_FILENAME_BYTES) {
    issues.push(createIssue('INVALID_FILENAME', {
      message: `${label} exceeds ${MAX_FILENAME_BYTES} UTF-8 bytes`,
      context: { bytes: Buffer.byteLength(segment, 'utf8'), max: MAX_FILENAME_BYTES },
    }));
  }
  return issues;
}

export function assertSafeSegment(segment, code = 'ILLEGAL_PATH_CHARACTER') {
  const issues = inspectPathSegment(segment);
  if (issues.length > 0) {
    throw new ValidationError(code, issues[0].message, { issues });
  }
  return segment;
}

/**
 * Validate that a relative target path stays inside `rootDir` and contains
 * only safe segments. Uses path.resolve + boundary comparison so `..` and
 * absolute-path injection cannot escape the repository root.
 */
export function resolveSafePath(rootDir, ...segments) {
  const root = resolve(rootDir);
  const issues = [];
  for (let i = 0; i < segments.length; i += 1) {
    issues.push(...inspectPathSegment(segments[i], `segment ${i + 1}`).map((issue) => ({
      ...issue,
      context: { ...issue.context, position: i },
    })));
  }
  if (issues.length > 0) {
    throw new ValidationError(issues[0].code, issues[0].message, { issues });
  }
  const target = resolve(root, ...segments);
  const boundary = root.endsWith(sep) ? root : `${root}${sep}`;
  if (target !== root && !target.startsWith(boundary)) {
    throw new ValidationError('ILLEGAL_PATH_CHARACTER', `Target path escapes root: ${segments.join('/')}`);
  }
  if (target.length > MAX_PATH_LENGTH) {
    throw new ValidationError('ILLEGAL_PATH_CHARACTER', `Target path exceeds ${MAX_PATH_LENGTH} characters`, {
      context: { length: target.length, max: MAX_PATH_LENGTH },
    });
  }
  return target;
}

/** Return a POSIX-style relative path for a set of safe segments. */
export function safeRelativePath(...segments) {
  for (const segment of segments) {
    const issues = inspectPathSegment(segment);
    if (issues.length > 0) {
      throw new ValidationError(issues[0].code, issues[0].message, { issues });
    }
  }
  return segments.join('/');
}

/** Validate a caller-supplied absolute or relative output path. */
export function assertWritablePath(outPath) {
  if (typeof outPath !== 'string' || outPath.trim() === '' || outPath.includes('\0')) {
    throw new ValidationError('INVALID_OPTION', 'Output path must be a non-empty string without NUL bytes');
  }
  if (outPath.includes('\uffff')) {
    throw new ValidationError('INVALID_OPTION', 'Output path contains invalid sentinel characters');
  }
  const resolved = resolve(outPath);
  if (isAbsolute(outPath) && resolved === resolve('/')) {
    throw new ValidationError('INVALID_OPTION', 'Output path must be a file, not a filesystem root');
  }
  const base = outPath.split(/[\\/]/u).pop() ?? '';
  if (base === '.' || base === '..') {
    throw new ValidationError('INVALID_OPTION', 'Output path must name a file');
  }
  return resolved;
}
