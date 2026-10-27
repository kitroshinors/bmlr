import { readFileSync } from 'node:fs';
import {
  SEVERITY,
  ValidationError,
  createIssue,
} from '../../errors/index.mjs';
import { parseFilenameStrict, identityKeyOf } from './filename.mjs';
import { decodeContent } from './encoding.mjs';
import { parseFrontMatter } from './front-matter.mjs';
import { validateMetadata } from './metadata.mjs';

/**
 * Parse a single corpus document from bytes or a file path.
 * All recoverable anomalies are returned as issues; fatal IO failures raise
 * a typed ValidationError with full context.
 */
