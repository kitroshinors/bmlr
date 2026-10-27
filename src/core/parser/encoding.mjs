import {
  SEVERITY,
  createIssue,
} from '../../errors/index.mjs';

const UTF8_BOM = [0xef, 0xbb, 0xbf];
const UTF16_LE_BOM = [0xff, 0xfe];
const UTF16_BE_BOM = [0xfe, 0xff];
const ALLOWED_CONTROL_CODES = new Set([0x09, 0x0a, 0x0d]);

function startsWithBytes(bytes, prefix) {
  return prefix.every((byte, index) => bytes[index] === byte);
}

/** Locate the first byte that cannot be decoded as UTF-8. */
function findInvalidUtf8Offset(bytes) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let index = 0; index < bytes.length; index += 1) {
    try {
      decoder.decode(bytes.subarray(index, index + 1), { stream: true });
    } catch {
      return index;
    }
  }
  return -1;
}

function findControlCharacters(text) {
  const hits = [];
  let line = 1;
  let column = 1;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\n') {
      line += 1;
      column = 1;
      continue;
    }
    column += 1;
    const code = text.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) {
      if (!ALLOWED_CONTROL_CODES.has(code)) {
        hits.push({ line, column, code });
      }
    }
  }
  return hits;
}

/**
 * Decode raw bytes with fatal UTF-8 validation, BOM handling and control
 * character checks. Empty and blank files are reported as typed issues.
 */
export function decodeContent(input, path) {
  const issues = [];
  let bytes;
  if (typeof input === 'string') {
    bytes = Buffer.from(input, 'utf8');
  } else if (Buffer.isBuffer(input)) {
    bytes = input;
  } else if (input instanceof Uint8Array) {
    bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  } else {
    issues.push(createIssue('INVALID_UTF8', {
      message: 'Content must be a string, Buffer, or Uint8Array',
      path,
    }));
    return { text: '', encoding: null, bom: null, byteLength: 0, lineCount: 0, issues };
  }

  const byteLength = bytes.length;
  if (byteLength === 0) {
    issues.push(createIssue('EMPTY_FILE', { message: 'File is empty (0 bytes)', path }));
    return { text: '', encoding: 'utf-8', bom: null, byteLength: 0, lineCount: 0, issues };
  }

  let bom = null;
  let start = 0;
  if (startsWithBytes(bytes, UTF16_LE_BOM) || startsWithBytes(bytes, UTF16_BE_BOM)) {
    bom = startsWithBytes(bytes, UTF16_LE_BOM) ? 'UTF-16LE' : 'UTF-16BE';
    issues.push(createIssue('UNSUPPORTED_ENCODING', {
      message: `Unsupported ${bom} BOM; UTF-8 is required`,
      path,
      context: { bom },
    }));
    return { text: '', encoding: bom, bom, byteLength, lineCount: 0, issues };
  }
  if (startsWithBytes(bytes, UTF8_BOM)) {
    bom = 'UTF-8';
    start = 3;
  }

  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(start));
  } catch {
    const offset = start + Math.max(0, findInvalidUtf8Offset(bytes.subarray(start)));
    issues.push(createIssue('INVALID_UTF8', {
      message: `Invalid UTF-8 byte at offset ${offset}`,
      path,
      context: { byteOffset: offset },
    }));
    return { text: '', encoding: 'utf-8', bom, byteLength, lineCount: 0, issues };
  }

  if (text.includes('\0')) {
    const index = text.indexOf('\0');
    issues.push(createIssue('CONTROL_CHARACTER', {
      message: 'NUL byte is not allowed in Markdown content',
      path,
      context: { code: 0, charIndex: index },
    }));
  }

  const controlHits = findControlCharacters(text).filter((hit) => hit.code !== 0);
  for (const hit of controlHits.slice(0, 10)) {
    issues.push(createIssue('CONTROL_CHARACTER', {
      message: `Disallowed control character U+${hit.code.toString(16).toUpperCase().padStart(4, '0')}`,
      path,
      line: hit.line,
      column: hit.column,
      context: { code: hit.code },
    }));
  }

  if (text.trim().length === 0) {
    issues.push(createIssue('BLANK_CONTENT', {
      message: 'File contains only whitespace',
      path,
    }));
  }

  const lineCount = text.length === 0 ? 0 : text.split(/\r\n|\n|\r/u).length;
  return {
    text,
    encoding: 'utf-8',
    bom,
    byteLength,
    lineCount,
    issues: issues.map((issue) => issue.severity === SEVERITY.ERROR ? issue : issue),
  };
}
