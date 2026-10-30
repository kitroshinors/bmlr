import { createIssue } from '../../errors/index.mjs';

export const FRONT_MATTER_DELIMITER = '---';
const QUOTED_SINGLE = /^'(.*)'$/su;
const QUOTED_DOUBLE = /^"(.*)"$/su;
const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*$/u;

function normalizeLineEndings(text) {
  return text.replace(/\r\n?/gu, '\n');
}

function parseScalar(raw, line, path) {
  const value = raw.trim();
  if (value === '') return null;
  if (value === 'null' || value === '~') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;

  const doubleMatch = QUOTED_DOUBLE.exec(value);
  if (doubleMatch) {
    try {
      const unescaped = JSON.parse(`"${doubleMatch[1].replace(/(?<!\\)"/gu, '\\"')}"`);
      return unescaped;
    } catch {
      return doubleMatch[1].replace(/\\(["\\])/gu, '$1');
    }
  }
  const singleMatch = QUOTED_SINGLE.exec(value);
  if (singleMatch) return singleMatch[1].replace(/''/gu, "'");

  if (value.startsWith('[') && value.endsWith(']')) {
    return value.slice(1, -1);
  }
  if (value.startsWith('"') || value.startsWith("'") || value.startsWith('[')) {
    return {
      error: createIssue('UNSUPPORTED_FRONT_MATTER_VALUE', {
        message: 'Unsupported or unclosed structured Front Matter value',
        path,
        line,
        context: { value: value.slice(0, 80) },
      }),
    };
  }
  return value;
}

function stripComments(raw) {
  const trimmed = raw.trimStart();
  if (trimmed.startsWith('#')) return '';
  return raw;
}

/**
 * Parse a YAML-subset Front Matter header (`---` fenced key: value lines).
 * Comments and blank lines are ignored. Never throws: all anomalies are
 * collected into `issues` with stable codes and line numbers.
 */
export function parseFrontMatter(text, path = null) {
  const normalized = normalizeLineEndings(typeof text === 'string' ? text : '');
  const lines = normalized.split('\n');
  const result = {
    data: {},
    raw: null,
    body: normalized,
    hasFrontMatter: false,
    startLine: null,
    endLine: null,
    issues: [],
  };

  if (lines[0] === undefined || lines[0].trim() !== FRONT_MATTER_DELIMITER) {
    result.issues.push(createIssue('MISSING_FRONT_MATTER', {
      message: 'Document has no --- Front Matter header',
      path,
    }));
    return result;
  }

  let endIndex = -1;
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index].trim() === FRONT_MATTER_DELIMITER) {
      endIndex = index;
      break;
    }
  }
  if (endIndex === -1) {
    result.issues.push(createIssue('UNCLOSED_FRONT_MATTER', {
      message: 'Front Matter header is missing a closing --- delimiter',
      path,
      line: 1,
    }));
    return result;
  }

  result.hasFrontMatter = true;
  result.startLine = 1;
  result.endLine = endIndex + 1;
  result.raw = lines.slice(1, endIndex).join('\n');
  result.body = lines.slice(endIndex + 1).join('\n').replace(/^\n/u, '');

  const data = {};
  const seen = new Set();
  for (let index = 1; index < endIndex; index += 1) {
    const lineNumber = index + 1;
    const content = stripComments(lines[index]);
    if (content.trim() === '') continue;
    const colonIndex = content.indexOf(':');
    if (colonIndex <= 0) {
      result.issues.push(createIssue('INVALID_FRONT_MATTER_LINE', {
        message: 'Front Matter line must be `key: value`',
        path,
        line: lineNumber,
        context: { text: content.trim().slice(0, 80) },
      }));
      continue;
    }
    const key = content.slice(0, colonIndex).trim();
    if (!KEY_PATTERN.test(key)) {
      result.issues.push(createIssue('INVALID_FRONT_MATTER_LINE', {
        message: `Invalid Front Matter key: ${key}`,
        path,
        line: lineNumber,
        field: key,
      }));
      continue;
    }
    if (seen.has(key.toLowerCase())) {
      result.issues.push(createIssue('DUPLICATE_FRONT_MATTER_KEY', {
        message: `Duplicate Front Matter key: ${key}`,
        path,
        line: lineNumber,
        field: key,
      }));
      continue;
    }
    seen.add(key.toLowerCase());

    const scalar = parseScalar(content.slice(colonIndex + 1), lineNumber, path);
    if (scalar && typeof scalar === 'object' && !Array.isArray(scalar) && scalar.error) {
      result.issues.push({ ...scalar.error, field: key });
      continue;
    }
    data[key] = scalar;
  }

  result.data = data;
  if (Object.keys(data).length === 0) {
    result.issues.push(createIssue('EMPTY_FRONT_MATTER', {
      message: 'Front Matter header contains no valid fields',
      path,
    }));
  }
  return result;
}

/** Serialize metadata back into a canonical Front Matter header + body. */
export function stringifyFrontMatter(data, body = '') {
  const keys = Object.keys(data).sort();
  const lines = [FRONT_MATTER_DELIMITER];
  for (const key of keys) {
    const value = data[key];
    if (value === null || value === undefined) continue;
    lines.push(`${key}: ${JSON.stringify(String(value))}`);
  }
  lines.push(FRONT_MATTER_DELIMITER);
  return `${lines.join('\n')}\n${body.replace(/^\n/u, '')}`;
}
