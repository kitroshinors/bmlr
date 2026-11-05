import { ValidationError, createIssue } from '../../errors/index.mjs';

/** Unicode normalization form applied to all document text before analysis. */
export const DEFAULT_NORMALIZATION_FORM = 'NFKC';

export const TEXT_LIMITS = Object.freeze({
  maxTitleLength: 160,
  maxTitleCodePoints: 120,
  maxSegmentLength: 255,
  maxDiagnosticLength: 120,
  minYear: 1990,
  maxYear: 2100,
});

const FULLWIDTH_COLON = '\uff1a';
const HALFWIDTH_COLON = ':';
const FULLWIDTH_HYPHEN = '\uff0d';
const FULLWIDTH_DASH = '\u2014';
const FULLWIDTH_SPACE = '\u3000';
const ILLEGAL_FILENAME_CHARS = /[<>:"|?*\u0000-\u001f\u007f]/u;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/iu;

/**
 * Strip a UTF-8 BOM (including BOMs introduced by repeated normalization)
 * and normalize Unicode width/compatibility variants deterministically.
 */
