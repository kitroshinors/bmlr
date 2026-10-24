/**
 * Typed error shared by all content pipeline modules.
 * `code` is stable and used by CLI entry points to classify failures.
 */
export class ContentError extends Error {
  constructor(code, message, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'ContentError';
    this.code = code;
  }
}

