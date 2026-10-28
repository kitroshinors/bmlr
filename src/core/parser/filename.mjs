import {
  ValidationError,
  createIssue,
} from '../../errors/index.mjs';

export const DEFAULT_FILENAME_RULES = Object.freeze({
  minYear: 1990,
  maxYear: 2100,
  maxColumnLength: 40,
  maxTopicLength: 160,
  maxPublisherLength: 60,
  maxFilenameLength: 255,
  allowedColumns: null,
  allowedPublishers: null,
  requireYear: false,
});

const STRICT_FILENAME_PATTERN = /^(?:(?<year>\d{4}))?(?<column>[^：]+)：(?<body>.+)\.md$/u;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u;

export function normalizeIdentity(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

export function identityKeyOf(metadata) {
  return [
    metadata.date ?? metadata.year ?? '',
    normalizeIdentity(metadata.column),
    normalizeIdentity(metadata.topic),
    normalizeIdentity(metadata.source ?? metadata.publisher),
  ].join('|');
}

export function filenameIdentityKey(parsed) {
  return normalizeIdentity(parsed.stem);
}

function normalizeRuleSet(options) {
  const rules = { ...DEFAULT_FILENAME_RULES, ...options };
  for (const key of ['minYear', 'maxYear', 'maxColumnLength', 'maxTopicLength', 'maxPublisherLength', 'maxFilenameLength']) {
    if (!Number.isInteger(rules[key]) || rules[key] < 0) {
      throw new ValidationError('INVALID_OPTION', `${key} must be a non-negative integer`, { field: key });
    }
  }
  if (rules.minYear > rules.maxYear) {
    throw new ValidationError('INVALID_OPTION', 'minYear must not exceed maxYear', { field: 'minYear' });
  }
  for (const key of ['allowedColumns', 'allowedPublishers']) {
    if (rules[key] !== null && !(Array.isArray(rules[key]) || rules[key] instanceof Set)) {
      throw new ValidationError('INVALID_OPTION', `${key} must be an array, Set, or null`, { field: key });
    }
  }
  return rules;
}

function inAllowList(value, list) {
  if (list === null) return true;
  const normalized = new Set([...list].map((item) => normalizeIdentity(item)));
  return normalized.has(normalizeIdentity(value));
}

/**
 * Strict filename parser. Unlike the legacy `parseFilename` facade, every
 * anomaly yields a typed issue with a stable code and context.
 */
