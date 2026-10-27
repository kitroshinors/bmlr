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
export function parseDocument(input, options = {}) {
  const path = options.path ?? null;
  let bytes = input;
  if (typeof input === 'string' && options.fromFile !== false && !input.includes('\n')) {
    try {
      bytes = readFileSync(input);
    } catch (error) {
      throw new ValidationError('FILE_READ_FAILED', `Cannot read document: ${input}`, {
        path,
        cause: error,
        context: { absolutePath: input },
      });
    }
  }

  const filename = parseFilenameStrict(path ?? options.filename ?? '', options.filenameRules);
  const decoded = decodeContent(bytes, path);
  const issues = [...filename.issues, ...decoded.issues];

  let frontMatter = {
    data: {},
    body: decoded.text.replace(/^\n/u, ''),
    hasFrontMatter: false,
    startLine: null,
    endLine: null,
    issues: [],
  };
  let metadataResult = {
    metadata: { title: null, date: null, column: null, keywords: [], source: null },
    issues: [],
    ok: false,
  };

  if (decoded.issues.every((issue) => issue.code !== 'INVALID_UTF8' && issue.code !== 'UNSUPPORTED_ENCODING')) {
    frontMatter = parseFrontMatter(decoded.text, path);
    issues.push(...frontMatter.issues);
    metadataResult = validateMetadata(frontMatter.data, {
      ...options.metadataRules,
      path,
      filename,
    });
    issues.push(...metadataResult.issues);
  }

  const bodyLines = frontMatter.body.length === 0 ? [] : frontMatter.body.split(/\r\n|\n|\r/u);
  if (frontMatter.hasFrontMatter && bodyLines.every((line) => line.trim() === '')) {
    issues.push(createIssue('BLANK_CONTENT', {
      message: 'Document body after Front Matter is blank',
      path,
    }));
  }

  const metadata = metadataResult.metadata;
  const identityKey = identityKeyOf({
    date: metadata.date ?? filename.year,
    column: metadata.column ?? filename.column,
    topic: metadata.title ?? filename.topic,
    source: metadata.source ?? filename.publisher,
  });

  const errors = issues.filter((issue) => issue.severity === SEVERITY.ERROR);
  const warnings = issues.filter((issue) => issue.severity === SEVERITY.WARNING);
  return {
    path,
    filename,
    encoding: decoded.encoding,
    bom: decoded.bom,
    byteLength: decoded.byteLength,
    lineCount: decoded.lineCount,
    frontMatter,
    metadata,
    body: frontMatter.body,
    identityKey,
    issues,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}
