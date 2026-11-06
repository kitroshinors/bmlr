import { ValidationError, createIssue } from '../../errors/index.mjs';

/** Unicode normalization form applied to all document text before analysis. */
export const DEFAULT_NORMALIZATION_FORM = 'NFKC';

export const TEXT_LIMITS = Object.freeze({
  maxTitleLength: 160,
  maxTitleCodePoints: 120,
  maxSegmentLength: 255,
  maxDiagnosticLength: 120,
  minYear: 1990,
  maxYear: 2100,
});

const FULLWIDTH_COLON = '\uff1a';
const HALFWIDTH_COLON = ':';
const FULLWIDTH_HYPHEN = '\uff0d';
const FULLWIDTH_DASH = '\u2014';
const FULLWIDTH_SPACE = '\u3000';
const ILLEGAL_FILENAME_CHARS = /[<>:"|?*\u0000-\u001f\u007f]/u;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu;

/**
 * Strip a UTF-8 BOM (including BOMs introduced by repeated normalization)
 * and normalize Unicode width/compatibility variants deterministically.
 */
export function stripBom(text) {
  if (typeof text !== 'string') return '';
  let result = text;
  while (result.startsWith('\ufeff')) {
    result = result.slice(1);
  }
  return result;
}

export function normalizeUnicode(text, form = DEFAULT_NORMALIZATION_FORM) {
  if (typeof text !== 'string') {
    throw new ValidationError('INVALID_OPTION', 'Text to normalize must be a string');
  }
  return stripBom(text).normalize(form);
}

/** Normalize full-width ASCII-like characters, colons, dashes and whitespace. */
export function normalizeText(input, options = {}) {
  const form = options.form ?? DEFAULT_NORMALIZATION_FORM;
  if (typeof input !== 'string') {
    return {
      text: '',
      original: typeof input === 'string' ? input : String(input ?? ''),
      bomStripped: false,
      normalized: false,
      issues: [createIssue('INVALID_OPTION', { message: 'Text must be a string' })],
    };
  }
  const bomStripped = input.charCodeAt(0) === 0xfeff;
  let text = normalizeUnicode(input, form)
    .replace(/\r\n?/gu, '\n')
    .replace(new RegExp(FULLWIDTH_SPACE, 'gu'), ' ')
    .replace(new RegExp(FULLWIDTH_COLON, 'gu'), HALFWIDTH_COLON)
    .replace(new RegExp(`${FULLWIDTH_HYPHEN}|${FULLWIDTH_DASH}`, 'gu'), '-')
    .replace(/[ \t]+/gu, ' ')
    .replace(/ *\n */gu, '\n')
    .trim();
  if (options.lowercase) text = text.toLowerCase();
  return {
    text,
    original: input,
    bomStripped,
    normalized: text !== input,
    issues: [],
  };
}

/** Normalize a filename segment while flagging illegal path characters. */
export function normalizeFilenameSegment(input, options = {}) {
  const maxLength = options.maxLength ?? TEXT_LIMITS.maxSegmentLength;
  const normalized = normalizeText(input ?? '');
  const text = normalized.text;
  const issues = [...normalized.issues];
  const illegal = [...text.matchAll(ILLEGAL_FILENAME_CHARS)].map((m) => m[0]);
  if (illegal.length > 0) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', {
      message: `Filename contains illegal characters: ${[...new Set(illegal)].join(' ')}`,
      context: { characters: [...new Set(illegal)].map((ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`) },
    }));
  }
  if (text === '.' || text === '..') {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', { message: 'Filename must not be a dot segment' }));
  }
  if (WINDOWS_RESERVED.test(text)) {
    issues.push(createIssue('ILLEGAL_PATH_CHARACTER', { message: 'Filename uses a reserved device name' }));
  }
  if (text.length > maxLength) {
    issues.push(createIssue('INVALID_FILENAME', {
      message: `Filename exceeds ${maxLength} characters`,
      context: { length: text.length, max: maxLength },
    }));
  }
  return { text, issues, bomStripped: normalized.bomStripped };
}

/**
 * Normalize a document title: remove BOM, apply NFKC, collapse whitespace,
 * then truncate oversized titles at a grapheme-safe boundary with an ellipsis.
 * Returns both the normalized title and a `TITLE_TRUNCATED` diagnostic when
 * truncation occurred.
 */
export function normalizeTitle(input, options = {}) {
  const maxLength = options.maxLength ?? TEXT_LIMITS.maxTitleLength;
  const maxCodePoints = options.maxCodePoints ?? TEXT_LIMITS.maxTitleCodePoints;
  if (!Number.isInteger(maxLength) || maxLength < 1 || !Number.isInteger(maxCodePoints) || maxCodePoints < 1) {
    throw new ValidationError('INVALID_OPTION', 'Title length limits must be positive integers');
  }
  const normalized = normalizeText(input ?? '');
  const issues = [...normalized.issues];
  let text = normalized.text.replace(/\s+/gu, ' ').trim();
  const originalLength = [...text].length;
  const effectiveLimit = Math.min(maxLength, maxCodePoints);
  if (originalLength > effectiveLimit) {
    const chars = [...text];
    text = `${chars.slice(0, Math.max(1, effectiveLimit - 1)).join('')}\u2026`;
    issues.push(createIssue('TITLE_TRUNCATED', {
      message: `Title truncated from ${originalLength} to ${[...text].length} characters`,
      field: 'title',
      context: { originalLength, truncatedLength: [...text].length, maxLength: effectiveLimit },
    }));
  }
  return {
    title: text,
    truncated: issues.some((issue) => issue.code === 'TITLE_TRUNCATED'),
    issues,
    bomStripped: normalized.bomStripped,
  };
}

/** Collapse a raw diagnostic message into one bounded, single-line string. */
export function formatDiagnosticMessage(message, maxLength = TEXT_LIMITS.maxDiagnosticLength) {
  const normalized = normalizeText(message ?? '');
  const singleLine = (normalized.text || 'Unknown error').replace(/\s+/gu, ' ');
  const chars = [...singleLine];
  return chars.length <= maxLength ? singleLine : `${chars.slice(0, Math.max(1, maxLength - 1)).join('')}\u2026`;
}
