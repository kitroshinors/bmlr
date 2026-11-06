/**
 * Unified, stable error catalog for metadata parsing and validation.
 * Codes are part of the machine-readable report contract and must not be
 * renamed without bumping the report schema version.
 */
export const SEVERITY = Object.freeze({
  ERROR: 'error',
  WARNING: 'warning',
  INFO: 'info',
});

export const ERROR_CATEGORIES = Object.freeze({
  FILENAME: 'filename',
  FRONT_MATTER: 'front_matter',
  METADATA: 'metadata',
  ENCODING: 'encoding',
  CONTENT: 'content',
  CORPUS: 'corpus',
  IO: 'io',
});

export const ERROR_CODE_META = Object.freeze({
  // Filename parsing
  INVALID_FILENAME: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  INVALID_EXTENSION: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  UNSAFE_FILENAME: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  FILENAME_PATTERN_MISMATCH: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  MISSING_YEAR_PREFIX: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.FILENAME },
  INVALID_YEAR: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  EMPTY_COLUMN: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  EMPTY_TOPIC: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  EMPTY_PUBLISHER: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  COLUMN_TOO_LONG: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  TOPIC_TOO_LONG: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  PUBLISHER_TOO_LONG: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  TITLE_TOO_LONG: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  TITLE_TRUNCATED: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.METADATA },
  ILLEGAL_PATH_CHARACTER: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FILENAME },
  INVALID_COLUMN: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  INVALID_SOURCE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  INVALID_TOPIC: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  DISALLOWED_COLUMN: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  DISALLOWED_SOURCE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },

  // Front Matter parsing
  MISSING_FRONT_MATTER: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.FRONT_MATTER },
  EMPTY_FRONT_MATTER: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.FRONT_MATTER },
  UNCLOSED_FRONT_MATTER: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FRONT_MATTER },
  INVALID_FRONT_MATTER_LINE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FRONT_MATTER },
  DUPLICATE_FRONT_MATTER_KEY: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FRONT_MATTER },
  UNSUPPORTED_FRONT_MATTER_VALUE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.FRONT_MATTER },

  // Metadata field rules
  MISSING_REQUIRED_FIELD: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  INVALID_DATE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  DATE_YEAR_MISMATCH: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.METADATA },
  TOPIC_MISMATCH: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.METADATA },
  INVALID_KEYWORDS: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  DUPLICATE_KEYWORD: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.METADATA },
  KEYWORD_COUNT_OUT_OF_RANGE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },
  KEYWORD_TOO_LONG: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.METADATA },

  // Encoding and content checks
  EMPTY_FILE: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CONTENT },
  BLANK_CONTENT: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CONTENT },
  INVALID_UTF8: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.ENCODING },
  UNSUPPORTED_ENCODING: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.ENCODING },
  CONTROL_CHARACTER: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.ENCODING },

  // Corpus-level checks
  DUPLICATE_IDENTITY: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CORPUS },
  DUPLICATE_FILENAME: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CORPUS },
  ROOT_NOT_FOUND: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  ROOT_NOT_DIRECTORY: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  ROOT_READ_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  FILE_READ_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  REPORT_WRITE_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  INDEX_WRITE_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  ATOMIC_WRITE_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
  ATOMIC_TEMP_CLEANUP_FAILED: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.IO },
  INDEX_BUILD_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CORPUS },
  ITEM_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CORPUS },
  BATCH_FAILED: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.CORPUS },
  INTERRUPTED_RECOVERY: { severity: SEVERITY.WARNING, category: ERROR_CATEGORIES.IO },
  INVALID_OPTION: { severity: SEVERITY.ERROR, category: ERROR_CATEGORIES.IO },
});

export const ERROR_CODES = Object.freeze(Object.keys(ERROR_CODE_META));

export function assertErrorCode(code) {
  if (!Object.hasOwn(ERROR_CODE_META, code)) {
    throw new TypeError(`Unknown validation error code: ${String(code)}`);
  }
  return ERROR_CODE_META[code];
}

/**
 * Create a serializable diagnostic object. Undefined metadata is omitted so
 * reports stay compact and deterministic.
 */
export function createIssue(code, details = {}) {
  const meta = assertErrorCode(code);
  const issue = {
    code,
    severity: details.severity ?? meta.severity,
    category: meta.category,
    message: details.message ?? code,
  };
  if (details.path !== undefined) issue.path = details.path;
  if (details.field !== undefined) issue.field = details.field;
  if (details.line !== undefined) issue.line = details.line;
  if (details.column !== undefined) issue.column = details.column;
  if (details.context !== undefined) issue.context = details.context;
  return issue;
}

export function formatIssue(issue) {
  const location = [issue.path, issue.field, issue.line !== undefined ? `L${issue.line}` : null]
    .filter(Boolean)
    .join(':');
  return `[${issue.severity.toUpperCase()} ${issue.code}] ${location ? `${location}: ` : ''}${issue.message}`;
}

/**
 * Typed exception carrying a stable code and structured context.
 * Used for fatal parser/IO failures and for strict-mode validation failures.
 */
export class ValidationError extends Error {
  constructor(code, message, options = {}) {
    assertErrorCode(code);
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ValidationError';
    this.code = code;
    this.path = options.path;
    this.field = options.field;
    this.context = options.context ?? {};
    this.issues = options.issues ?? [createIssue(code, {
      message,
      path: options.path,
      field: options.field,
      context: options.context,
    })];
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      path: this.path ?? null,
      field: this.field ?? null,
      context: this.context,
      issues: this.issues,
    };
  }
}
