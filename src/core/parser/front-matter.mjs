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
