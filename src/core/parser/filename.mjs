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
    .trim();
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
export function parseFilenameStrict(name, options = {}) {
  const rules = normalizeRuleSet(options);
  const issues = [];
  const empty = {
    filename: typeof name === 'string' ? name : null,
    stem: null,
    year: null,
    column: null,
    topic: null,
    publisher: null,
    identityKey: null,
    issues,
  };

  if (typeof name !== 'string' || name.length === 0) {
    issues.push(createIssue('INVALID_FILENAME', { message: 'Filename must be a non-empty string' }));
    return empty;
  }
  if (CONTROL_CHARACTERS.test(name)) {
    issues.push(createIssue('UNSAFE_FILENAME', {
      message: 'Filename contains control characters',
      context: { filename: name },
    }));
    return empty;
  }
  if (name.includes('/') || name.includes('\\') || name.includes('\0')) {
    issues.push(createIssue('UNSAFE_FILENAME', {
      message: 'Filename must not contain path separators',
      context: { filename: name },
    }));
    return empty;
  }
  if (name.length > rules.maxFilenameLength) {
    issues.push(createIssue('INVALID_FILENAME', {
      message: `Filename exceeds ${rules.maxFilenameLength} characters`,
      context: { length: name.length, max: rules.maxFilenameLength },
    }));
    return empty;
  }
  if (!name.toLowerCase().endsWith('.md')) {
    issues.push(createIssue('INVALID_EXTENSION', {
      message: 'Expected a .md file',
      context: { extension: name.includes('.') ? `.${name.split('.').pop()}` : '' },
    }));
    return empty;
  }

  const stem = name.slice(0, -3);
  empty.stem = stem;
  const match = STRICT_FILENAME_PATTERN.exec(name);
  if (!match) {
    issues.push(createIssue('FILENAME_PATTERN_MISMATCH', {
      message: 'Filename does not match [<year>]<column>：<topic>-<publisher>.md',
      context: { pattern: '[<year>]<column>：<topic>-<publisher>.md' },
    }));
    return empty;
  }

  const { year, column, body } = match.groups;
  const trimmedColumn = column.trim();
  const dashIndex = body.lastIndexOf('-');
  const topic = (dashIndex > 0 ? body.slice(0, dashIndex) : body).trim();
  const publisher = dashIndex > 0 ? body.slice(dashIndex + 1).trim() : '';

  if (!year) {
    if (rules.requireYear) {
      issues.push(createIssue('INVALID_YEAR', { message: 'Required 4-digit year prefix is missing' }));
    } else {
      issues.push(createIssue('MISSING_YEAR_PREFIX', { message: 'Missing 4-digit year prefix' }));
    }
  } else {
    const yearNumber = Number(year);
    if (yearNumber < rules.minYear || yearNumber > rules.maxYear) {
      issues.push(createIssue('INVALID_YEAR', {
        message: `Year ${year} outside allowed range ${rules.minYear}-${rules.maxYear}`,
        field: 'year',
        context: { year, minYear: rules.minYear, maxYear: rules.maxYear },
      }));
    }
  }

  if (trimmedColumn.length === 0) {
    issues.push(createIssue('EMPTY_COLUMN', { message: 'Column segment is empty', field: 'column' }));
  } else {
    if (trimmedColumn.length > rules.maxColumnLength) {
      issues.push(createIssue('COLUMN_TOO_LONG', {
        message: `Column exceeds ${rules.maxColumnLength} characters`,
        field: 'column',
        context: { length: trimmedColumn.length, max: rules.maxColumnLength },
      }));
    }
    if (!inAllowList(trimmedColumn, rules.allowedColumns)) {
      issues.push(createIssue('DISALLOWED_COLUMN', {
        message: `Column is not in the allow list: ${trimmedColumn}`,
        field: 'column',
        context: { column: trimmedColumn },
      }));
    }
  }

  if (topic.length === 0) {
    issues.push(createIssue('EMPTY_TOPIC', { message: 'Topic segment is empty', field: 'topic' }));
  } else if (topic.length > rules.maxTopicLength) {
    issues.push(createIssue('TOPIC_TOO_LONG', {
      message: `Topic exceeds ${rules.maxTopicLength} characters`,
      field: 'topic',
      context: { length: topic.length, max: rules.maxTopicLength },
    }));
  }
  if (dashIndex === 0) {
    issues.push(createIssue('EMPTY_TOPIC', { message: 'Topic starts with a hyphen', field: 'topic' }));
  }

  if (dashIndex > 0 && publisher.length === 0) {
    issues.push(createIssue('EMPTY_PUBLISHER', { message: 'Publisher segment is empty', field: 'publisher' }));
  } else if (publisher.length > 0) {
    if (publisher.length > rules.maxPublisherLength) {
      issues.push(createIssue('PUBLISHER_TOO_LONG', {
        message: `Publisher exceeds ${rules.maxPublisherLength} characters`,
        field: 'publisher',
        context: { length: publisher.length, max: rules.maxPublisherLength },
      }));
    }
    if (!inAllowList(publisher, rules.allowedPublishers)) {
      issues.push(createIssue('DISALLOWED_SOURCE', {
        message: `Publisher is not in the allow list: ${publisher}`,
        field: 'publisher',
        context: { publisher },
      }));
    }
  }
  if (dashIndex === 0) {
    issues.push(createIssue('EMPTY_TOPIC', { message: 'Topic starts with a hyphen', field: 'topic' }));
  }

  const parsed = {
    filename: name,
    stem,
    year: year ?? null,
    column: trimmedColumn.length > 0 ? trimmedColumn : null,
    topic: topic.length > 0 ? topic : null,
    publisher: publisher.length > 0 ? publisher : null,
    identityKey: filenameIdentityKey({ stem }),
    issues,
  };
  return parsed;
}

/** Parse a filename or throw a ValidationError aggregating all issues. */
export function parseFilenameOrThrow(name, options = {}) {
  const parsed = parseFilenameStrict(name, options);
  const errors = parsed.issues.filter((issue) => issue.severity === 'error');
  if (errors.length > 0) {
    throw new ValidationError(errors[0].code, errors[0].message, {
      field: errors[0].field,
      issues: errors,
      context: { filename: name },
    });
  }
  return parsed;
}
