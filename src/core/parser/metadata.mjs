import {
  SEVERITY,
  createIssue,
} from '../../errors/index.mjs';
import { normalizeIdentity } from './filename.mjs';

export const DEFAULT_METADATA_RULES = Object.freeze({
  minYear: 1990,
  maxYear: 2100,
  minKeywords: 1,
  maxKeywords: 10,
  maxKeywordLength: 40,
  maxTitleLength: 160,
  maxColumnLength: 40,
  maxSourceLength: 60,
  allowedColumns: null,
  allowedSources: null,
  allowYearMismatch: true,
});

const ISO_DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/u;
const FORBIDDEN_KEYWORD_CHARS = /[,;:\n\r]/u;

export function isValidIsoDate(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function requireString(data, field, path, issues, maxLength, maxCode) {
  const value = data[field];
  if (value === undefined || value === null || String(value).trim() === '') {
    issues.push(createIssue('MISSING_REQUIRED_FIELD', {
      message: `Required field '${field}' is missing or empty`,
      path,
      field,
    }));
    return null;
  }
  if (typeof value !== 'string') {
    issues.push(createIssue('INVALID_TOPIC', {
      message: `Field '${field}' must be a string`,
      path,
      field,
      context: { type: typeof value },
    }));
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    issues.push(createIssue(maxCode, {
      message: `Field '${field}' exceeds ${maxLength} characters`,
      path,
      field,
      context: { length: trimmed.length, max: maxLength },
    }));
  }
  return trimmed;
}

function parseKeywordList(value, path, issues, rules) {
  let rawItems;
  if (Array.isArray(value)) {
    rawItems = value;
  } else if (typeof value === 'string') {
    rawItems = value.split(/[|;]/u);
  } else {
    issues.push(createIssue('INVALID_KEYWORDS', {
      message: "Field 'keywords' must be an array or a pipe/semicolon separated string",
      path,
      field: 'keywords',
      context: { type: typeof value },
    }));
    return [];
  }

  if (rawItems.length < rules.minKeywords || rawItems.length > rules.maxKeywords) {
    issues.push(createIssue('KEYWORD_COUNT_OUT_OF_RANGE', {
      message: `Keyword count must be between ${rules.minKeywords} and ${rules.maxKeywords}`,
      path,
      field: 'keywords',
      context: { count: rawItems.length, min: rules.minKeywords, max: rules.maxKeywords },
    }));
  }

  const keywords = [];
  const seen = new Set();
  for (const item of rawItems) {
    if (typeof item !== 'string') {
      issues.push(createIssue('INVALID_KEYWORDS', {
        message: 'Every keyword must be a string',
        path,
        field: 'keywords',
      }));
      continue;
    }
    const keyword = item.trim();
    if (keyword.length === 0 || FORBIDDEN_KEYWORD_CHARS.test(keyword)) {
      issues.push(createIssue('INVALID_KEYWORDS', {
        message: 'Keyword is empty or contains forbidden characters (, : ; newline)',
        path,
        field: 'keywords',
        context: { keyword: keyword.slice(0, 80) },
      }));
      continue;
    }
    if (keyword.length > rules.maxKeywordLength) {
      issues.push(createIssue('KEYWORD_TOO_LONG', {
        message: `Keyword exceeds ${rules.maxKeywordLength} characters`,
        path,
        field: 'keywords',
        context: { length: keyword.length, max: rules.maxKeywordLength },
      }));
    }
    const key = normalizeIdentity(keyword);
    if (seen.has(key)) {
      issues.push(createIssue('DUPLICATE_KEYWORD', {
        message: `Duplicate keyword: ${keyword}`,
        path,
        field: 'keywords',
        context: { keyword },
      }));
      continue;
    }
    seen.add(key);
    keywords.push(keyword);
  }
  return keywords;
}

function inAllowList(value, list) {
  if (list === null) return true;
  const normalized = new Set([...list].map((item) => normalizeIdentity(item)));
  return normalized.has(normalizeIdentity(value));
}

/**
 * Validate Front Matter metadata against config/content.schema.json rules.
 * Cross-checks against the parsed filename when provided.
 */
export function validateMetadata(data, options = {}) {
  const rules = { ...DEFAULT_METADATA_RULES, ...options };
  const issues = [];
  const path = options.path ?? null;
  const filename = options.filename ?? null;
  const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};

  const title = requireString(source, 'title', path, issues, rules.maxTitleLength, 'TOPIC_TOO_LONG');
  const column = requireString(source, 'column', path, issues, rules.maxColumnLength, 'COLUMN_TOO_LONG');
  const publisher = requireString(source, 'source', path, issues, rules.maxSourceLength, 'PUBLISHER_TOO_LONG');

  let date = null;
  const rawDate = source.date;
  if (rawDate === undefined || rawDate === null || String(rawDate).trim() === '') {
    issues.push(createIssue('MISSING_REQUIRED_FIELD', {
      message: "Required field 'date' is missing or empty",
      path,
      field: 'date',
    }));
  } else if (!isValidIsoDate(String(rawDate).trim())) {
    issues.push(createIssue('INVALID_DATE', {
      message: `Invalid calendar date: ${String(rawDate).trim()}`,
      path,
      field: 'date',
      context: { value: String(rawDate).trim(), expected: 'YYYY-MM-DD' },
    }));
  } else {
    date = String(rawDate).trim();
    const year = Number(date.slice(0, 4));
    if (year < rules.minYear || year > rules.maxYear) {
      issues.push(createIssue('INVALID_DATE', {
        message: `Date year ${year} outside allowed range ${rules.minYear}-${rules.maxYear}`,
        path,
        field: 'date',
        context: { year, minYear: rules.minYear, maxYear: rules.maxYear },
      }));
    }
  }

  if (source.keywords === undefined || source.keywords === null || source.keywords === '') {
    issues.push(createIssue('MISSING_REQUIRED_FIELD', {
      message: "Required field 'keywords' is missing or empty",
      path,
      field: 'keywords',
    }));
  }
  const keywords = parseKeywordList(source.keywords, path, issues, rules);

  if (column && !inAllowList(column, rules.allowedColumns)) {
    issues.push(createIssue('DISALLOWED_COLUMN', {
      message: `Column is not in the allow list: ${column}`,
      path,
      field: 'column',
      context: { column },
    }));
  }
  if (publisher && !inAllowList(publisher, rules.allowedSources)) {
    issues.push(createIssue('DISALLOWED_SOURCE', {
      message: 'Source is not in the allow list',
      path,
      field: 'source',
      context: { source: publisher },
    }));
  }

  if (filename) {
    if (date && filename.year && date.slice(0, 4) !== filename.year && !rules.allowYearMismatch) {
      issues.push(createIssue('DATE_YEAR_MISMATCH', {
        message: `Front Matter year ${date.slice(0, 4)} differs from filename year ${filename.year}`,
        path,
        field: 'date',
        context: { frontMatterYear: date.slice(0, 4), filenameYear: filename.year },
      }));
    }
    if (title && filename.topic && normalizeIdentity(title) !== normalizeIdentity(filename.topic)) {
      issues.push(createIssue('TOPIC_MISMATCH', {
        message: 'Front Matter title differs from filename topic',
        path,
        field: 'title',
        context: { title, filenameTopic: filename.topic },
      }));
    }
    if (column && filename.column && normalizeIdentity(column) !== normalizeIdentity(filename.column)) {
      issues.push(createIssue('INVALID_COLUMN', {
        message: 'Front Matter column differs from filename column',
        path,
        field: 'column',
        context: { column, filenameColumn: filename.column },
      }));
    }
    if (publisher && filename.publisher && normalizeIdentity(publisher) !== normalizeIdentity(filename.publisher)) {
      issues.push(createIssue('INVALID_SOURCE', {
        message: 'Front Matter source differs from filename publisher',
        path,
        field: 'source',
        context: { source: publisher, filenamePublisher: filename.publisher },
      }));
    }
  }

  return {
    metadata: { title, date, column, keywords, source: publisher },
    issues,
    ok: issues.every((issue) => issue.severity !== SEVERITY.ERROR),
  };
}
