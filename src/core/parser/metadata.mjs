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

