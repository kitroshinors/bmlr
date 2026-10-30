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
