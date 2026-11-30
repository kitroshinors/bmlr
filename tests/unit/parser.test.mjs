import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import test from 'node:test';

import { parseDocument } from '../../src/core/parser/document.mjs';
import { decodeContent } from '../../src/core/parser/encoding.mjs';
import {
  normalizeIdentity,
  parseFilenameOrThrow,
  parseFilenameStrict,
} from '../../src/core/parser/filename.mjs';
import {
  FRONT_MATTER_DELIMITER,
  parseFrontMatter,
  stringifyFrontMatter,
} from '../../src/core/parser/front-matter.mjs';
import { DEFAULT_METADATA_RULES, isValidIsoDate, validateMetadata } from '../../src/core/parser/metadata.mjs';
import { ValidationError, createIssue } from '../../src/errors/index.mjs';
import { copyFixtureToTemp, fixturePath, readFixtureBytes } from '../helpers/fixtures.mjs';

function codes(issues) {
  return issues.map((issue) => issue.code);
}

function validFrontMatter(overrides = {}) {
  return { title: '主题A', date: '2026-03-01', column: '甲栏目', keywords: '关键词一|关键词二', source: '媒体X', ...overrides };
}

test('parseFilenameStrict parses standard and hyphenated corpus names', () => {
  const standard = parseFilenameStrict('2026一分钟专栏：500万正规彩票官网-芒果解密.md');
  assert.equal(standard.year, '2026');
  assert.equal(standard.column, '一分钟专栏');
  assert.equal(standard.topic, '500万正规彩票官网');
  assert.equal(standard.publisher, '芒果解密');
  assert.deepEqual(standard.issues, []);

  const hyphenated = parseFilenameStrict('2026答疑要点：55世纪-welcome-腾讯慧眼.md');
  assert.equal(hyphenated.topic, '55世纪-welcome');
  assert.equal(hyphenated.publisher, '腾讯慧眼');
  assert.equal(hyphenated.identityKey, normalizeIdentity(hyphenated.stem));
});

test('parseFilenameStrict records missing year as a warning and enforces requireYear', () => {
  const lenient = parseFilenameStrict('一分钟分享：welcome彩票官方网站-顺丰读报.md');
  assert.equal(lenient.year, null);
  assert.deepEqual(codes(lenient.issues), ['MISSING_YEAR_PREFIX']);
  assert.equal(lenient.issues[0].severity, 'warning');

  const strict = parseFilenameStrict('一分钟分享：welcome彩票官方网站-顺丰读报.md', { requireYear: true });
  assert.deepEqual(codes(strict.issues), ['INVALID_YEAR']);
  assert.equal(strict.issues[0].severity, 'error');
});
