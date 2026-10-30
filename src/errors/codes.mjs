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

