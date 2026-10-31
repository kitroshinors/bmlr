import { createIssue } from '../errors/index.mjs';
import { identityKeyOf, normalizeIdentity } from '../core/parser/index.mjs';

/**
 * Tracks document identities across a corpus to detect duplicate logical
 * documents and duplicate filenames without mutating the input records.
 */
