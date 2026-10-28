import {
  ValidationError,
  createIssue,
} from '../../errors/index.mjs';

export const DEFAULT_FILENAME_RULES = Object.freeze({
  minYear: 1990,
  maxYear: 2100,
  maxColumnLength: 40,
  maxTopicLength: 160,
  maxPublisherLength: 60,
  maxFilenameLength: 255,
  allowedColumns: null,
  allowedPublishers: null,
  requireYear: false,
});

const STRICT_FILENAME_PATTERN = /^(?:(?<year>\d{4}))?(?<column>[^：]+)：(?<body>.+)\.md$/u;
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u;

export function normalizeIdentity(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

export function identityKeyOf(metadata) {
  return [
    metadata.date ?? metadata.year ?? '',
    normalizeIdentity(metadata.column),
    normalizeIdentity(metadata.topic),
    normalizeIdentity(metadata.source ?? metadata.publisher),
  ].join('|');
}

export function filenameIdentityKey(parsed) {
  return normalizeIdentity(parsed.stem);
}

