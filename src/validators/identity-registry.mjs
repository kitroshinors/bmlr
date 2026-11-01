import { createIssue } from '../errors/index.mjs';
import { identityKeyOf, normalizeIdentity } from '../core/parser/index.mjs';

/**
 * Tracks document identities across a corpus to detect duplicate logical
 * documents and duplicate filenames without mutating the input records.
 */
export class IdentityRegistry {
  constructor() {
    this.byIdentity = new Map();
    this.byFilename = new Map();
  }

  register(identityKey, path, options = {}) {
    const issues = [];
    const key = normalizeIdentity(identityKey);
    const filenameKey = options.filename ? normalizeIdentity(options.filename) : null;

    if (key) {
      const existing = this.byIdentity.get(key);
      if (existing) {
        issues.push(createIssue('DUPLICATE_IDENTITY', {
          message: `Duplicate metadata identity also found in ${existing}`,
          path,
          field: 'identity',
          context: { identityKey: key, firstPath: existing },
        }));
      } else {
        this.byIdentity.set(key, path);
      }
    }

    if (filenameKey) {
      const existingFile = this.byFilename.get(filenameKey);
      if (existingFile) {
        issues.push(createIssue('DUPLICATE_FILENAME', {
          message: `Duplicate normalized filename also found in ${existingFile}`,
          path,
          field: 'filename',
          context: { filename: options.filename, firstPath: existingFile },
        }));
      } else {
        this.byFilename.set(filenameKey, path);
      }
    }
    return issues;
  }

  registerDocument(document) {
    const metadata = document.metadata ?? {};
    const key = document.identityKey ?? identityKeyOf({
      date: metadata.date,
      column: metadata.column,
      topic: metadata.title,
      source: metadata.source,
    });
    return this.register(key, document.path ?? '<unknown>', {
      filename: document.filename?.filename ?? document.path,
    });
  }

  get size() {
    return this.byIdentity.size;
  }
}
