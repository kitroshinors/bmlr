import { resolve, sep, isAbsolute } from 'node:path';
import { createIssue, ValidationError } from '../../errors/index.mjs';

export const MAX_PATH_LENGTH = 240;
export const MAX_FILENAME_BYTES = 255;
const ILLEGAL_WINDOWS_CHARS = /[<>:"|?*\u0000-\u001f\u007f]/u;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu;

/**
 * Validate a single path segment (file or directory name).
 * Returns a list of diagnostics rather than throwing so callers can isolate
 * an individual document failure.
 */
