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
