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

export function assertSafeSegment(segment, code = 'UNSAFE_PATH') {
  if (
    typeof segment !== 'string' ||
    segment.length === 0 ||
    segment === '.' ||
    segment === '..' ||
    segment.includes('/') ||
    segment.includes('\\') ||
    segment.includes('\0')
  ) {
    throw new ContentError(code, `Unsafe path segment: ${String(segment)}`);
  }
  return segment;
}
