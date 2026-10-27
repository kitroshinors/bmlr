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

