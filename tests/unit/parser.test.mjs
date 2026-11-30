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

test('parseFilenameStrict rejects control characters, separators, length and extension', () => {
  assert.deepEqual(codes(parseFilenameStrict('').issues), ['INVALID_FILENAME']);
  assert.deepEqual(codes(parseFilenameStrict(null).issues), ['INVALID_FILENAME']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题\0-媒体.md').issues), ['UNSAFE_FILENAME']);
  assert.deepEqual(codes(parseFilenameStrict('dir/2026栏目：主题-媒体.md').issues), ['UNSAFE_FILENAME']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题-媒体.txt').issues), ['INVALID_EXTENSION']);

  const oversized = parseFilenameStrict(`${'2026栏目：'.padEnd(260, '主')}-媒体.md`);
  assert.deepEqual(codes(oversized.issues), ['INVALID_FILENAME']);
  assert.equal(oversized.issues[0].context.max, 255);
});

test('parseFilenameStrict reports pattern, segment, year and length anomalies', () => {
  assert.deepEqual(codes(parseFilenameStrict('2026无分隔符.md').issues), ['FILENAME_PATTERN_MISMATCH']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题-.md').issues), ['EMPTY_PUBLISHER']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：-媒体.md').issues), ['EMPTY_TOPIC']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：-主题-媒体.md').issues), ['EMPTY_TOPIC', 'EMPTY_TOPIC']);
  assert.deepEqual(codes(parseFilenameStrict('1980栏目：主题-媒体.md').issues), ['INVALID_YEAR']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题-媒体.md', { minYear: 2030 })).issues, ['INVALID_YEAR']);

  const long = parseFilenameStrict('2026栏目：' + '主'.repeat(161) + '-媒体.md');
  assert.ok(codes(long.issues).includes('TOPIC_TOO_LONG'));
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题-媒体.md', { allowedColumns: ['其他栏目'] }).issues), ['DISALLOWED_COLUMN']);
  assert.deepEqual(codes(parseFilenameStrict('2026栏目：主题-媒体.md', { allowedPublishers: ['其他媒体'] }).issues), ['DISALLOWED_SOURCE']);
});

test('parseFilenameStrict validates rule options and parseFilenameOrThrow aggregates issues', () => {
  assert.throws(
    () => parseFilenameStrict('2026栏目：主题-媒体.md', { minYear: -1 }),
    (err) => err instanceof ValidationError && err.code === 'INVALID_OPTION',
  );
  assert.throws(
    () => parseFilenameStrict('2026栏目：主题-媒体.md', { minYear: 2026, maxYear: 2000 }),
    (err) => err instanceof ValidationError && err.code === 'INVALID_OPTION',
  );
  assert.throws(
    () => parseFilenameStrict('2026栏目：主题-媒体.md', { allowedColumns: '栏目' }),
    (err) => err instanceof ValidationError && err.code === 'INVALID_OPTION',
  );

  assert.equal(parseFilenameOrThrow('2026栏目：主题-媒体.md').year, '2026');
  assert.throws(
    () => parseFilenameOrThrow('2026栏目：主题-媒体.txt'),
    (err) => err instanceof ValidationError && err.code === 'INVALID_EXTENSION' && err.issues.length === 1,
  );
});

test('decodeContent handles UTF-8 text, BOM and CRLF line counting', () => {
  const plain = decodeContent(Buffer.from('第一行\r\n第二行\n', 'utf8'), 'plain.md');
  assert.equal(plain.encoding, 'utf-8');
  assert.equal(plain.bom, null);
  assert.equal(plain.lineCount, 3);
  assert.equal(plain.text, '第一行\r\n第二行\n');
  assert.deepEqual(plain.issues, []);

  const bom = decodeContent(readFixtureBytes('bom', '2026BOM栏目：带BOM内容-媒体X.md'), 'bom.md');
  assert.equal(bom.bom, 'UTF-8');
  assert.equal(bom.text.startsWith(FRONT_MATTER_DELIMITER), true);
  assert.deepEqual(bom.issues, []);

  const repeatedBom = decodeContent(Buffer.from('\ufeff\ufeff正文'), 'repeated.md');
  assert.equal(repeatedBom.bom, 'UTF-8');
  assert.deepEqual(repeatedBom.issues, []);
});

test('decodeContent reports empty, blank, invalid UTF-8, UTF-16 BOM and control characters', () => {
  assert.deepEqual(codes(decodeContent(Buffer.alloc(0), 'empty.md').issues), ['EMPTY_FILE']);
  assert.deepEqual(codes(decodeContent(Buffer.from('  \t\n\r\n ', 'utf8'), 'blank.md').issues), ['BLANK_CONTENT']);
  assert.deepEqual(codes(decodeContent(42, 'bad-input.md').issues), ['INVALID_UTF8']);

  const invalid = decodeContent(Buffer.from([0x61, 0xff, 0x62]), 'bad.md');
  assert.equal(invalid.issues[0].code, 'INVALID_UTF8');
  assert.equal(invalid.issues[0].context.byteOffset, 1);

  assert.deepEqual(codes(decodeContent(Buffer.from([0xff, 0xfe, 0x61]), 'le.md').issues), ['UNSUPPORTED_ENCODING']);
  assert.equal(decodeContent(Buffer.from([0xfe, 0xff, 0x61]), 'be.md').bom, 'UTF-16BE');

  const controls = decodeContent(Buffer.from('行一\u0000行二\u0007行三', 'utf8'), 'ctrl.md');
  assert.ok(codes(controls.issues).includes('CONTROL_CHARACTER'));
  assert.ok(controls.issues.some((issue) => issue.context.code === 0));
  assert.ok(controls.issues.some((issue) => issue.context.code === 7));
});

test('parseFrontMatter parses scalars, comments and CRLF; stringifyFrontMatter round-trips', () => {
  const text = '---\r\n# comment\r\ntitle: "引号:值"\r\ndate: 2026-03-01\r\ncount: 12\r\nflag: true\r\ntags: [a, b]\r\n---\r\n正文';
  const parsed = parseFrontMatter(text, 'doc.md');
  assert.equal(parsed.hasFrontMatter, true);
  assert.equal(parsed.endLine, 8);
  assert.equal(parsed.body, '正文');
  assert.deepEqual(parsed.data, {
    title: '引号:值',
    date: '2026-03-01',
    count: '12',
    flag: true,
    tags: 'a, b',
  });
  assert.deepEqual(parsed.issues, []);

  const serialized = stringifyFrontMatter(parsed.data, parsed.body);
  assert.equal(parseFrontMatter(serialized).data.title, '引号:值');
  assert.equal(parseFrontMatter(serialized).body, '正文');
});

test('parseFrontMatter reports missing, unclosed, duplicate and malformed fields', () => {
  assert.deepEqual(codes(parseFrontMatter('只有正文').issues), ['MISSING_FRONT_MATTER']);
  assert.deepEqual(codes(parseFrontMatter('---\ntitle: A\n正文').issues), ['UNCLOSED_FRONT_MATTER']);
  assert.deepEqual(codes(parseFrontMatter('---\n\n---\n正文').issues), ['EMPTY_FRONT_MATTER']);

  const dup = parseFrontMatter('---\ntitle: A\nTitle: B\nbad line\n1key: v\nvalue: [未闭合\n---\n正文');
  assert.ok(codes(dup.issues).includes('DUPLICATE_FRONT_MATTER_KEY'));
  assert.ok(codes(dup.issues).includes('INVALID_FRONT_MATTER_LINE'));
  assert.ok(codes(dup.issues).includes('UNSUPPORTED_FRONT_MATTER_VALUE'));
  assert.equal(dup.issues.find((issue) => issue.code === 'DUPLICATE_FRONT_MATTER_KEY').line, 3);
  assert.deepEqual(dup.data, { title: 'A' });

  assert.deepEqual(codes(parseFrontMatter(null).issues), ['MISSING_FRONT_MATTER']);
  assert.equal(parseFrontMatter("---\nquote: 'it''s ok'\nempty: ~\n---\n").data.quote, "it's ok");
  assert.equal(parseFrontMatter('---\nquote: "it\'s ok"\nempty: ~\n---\n').data.empty, null);
});

test('isValidIsoDate rejects calendar overflow and non-strings', () => {
  assert.equal(isValidIsoDate('2026-02-28'), true);
  assert.equal(isValidIsoDate('2024-02-29'), true);
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('2026-13-01'), false);
  assert.equal(isValidIsoDate('2026-00-10'), false);
  assert.equal(isValidIsoDate('2026-04-31'), false);
  assert.equal(isValidIsoDate(20260301), false);
  assert.equal(isValidIsoDate('2026-3-1'), false);
});

test('validateMetadata checks required fields, keywords, allow lists and filename cross-checks', () => {
  const ok = validateMetadata(validFrontMatter());
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.metadata.keywords, ['关键词一', '关键词二']);
  assert.equal(DEFAULT_METADATA_RULES.minKeywords, 1);

  const empty = validateMetadata({});
  assert.equal(empty.ok, false);
  assert.equal(codes(empty.issues).filter((code) => code === 'MISSING_REQUIRED_FIELD').length, 5);

  const bad = validateMetadata(validFrontMatter({
    date: '2026-02-30',
    title: '主'.repeat(161),
    keywords: '一|一|含:冒号|' + '长'.repeat(41),
    column: 123,
    source: ' '.repeat(3),
  }));
  assert.ok(codes(bad.issues).includes('INVALID_DATE'));
  assert.ok(codes(bad.issues).includes('TOPIC_TOO_LONG'));
  assert.ok(codes(bad.issues).includes('INVALID_TOPIC'));
  assert.ok(codes(bad.issues).includes('MISSING_REQUIRED_FIELD'));
  assert.ok(codes(bad.issues).includes('DUPLICATE_KEYWORD'));
  assert.ok(codes(bad.issues).includes('INVALID_KEYWORDS'));
  assert.ok(codes(bad.issues).includes('KEYWORD_TOO_LONG'));

  const counts = validateMetadata(validFrontMatter({ keywords: Array(11).fill('词') }));
  assert.ok(codes(counts.issues).includes('KEYWORD_COUNT_OUT_OF_RANGE'));
  assert.ok(codes(validateMetadata(validFrontMatter({ keywords: 7 })).issues).includes('INVALID_KEYWORDS'));
});

test('validateMetadata cross-checks filename segments and allow lists', () => {
  const filename = parseFilenameStrict('2026甲栏目：主题A-媒体X.md');
  const clean = validateMetadata(validFrontMatter({ title: '主题A' }), { filename });
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.issues, []);

  const mismatched = validateMetadata(validFrontMatter({ title: '别的话题', column: '乙栏目', source: '媒体Y', date: '2025-01-01' }), {
    filename,
    allowYearMismatch: false,
  });
  assert.ok(codes(mismatched.issues).includes('TOPIC_MISMATCH'));
  assert.ok(codes(mismatched.issues).includes('INVALID_COLUMN'));
  assert.ok(codes(mismatched.issues).includes('INVALID_SOURCE'));
  assert.ok(codes(mismatched.issues).includes('DATE_YEAR_MISMATCH'));

  const allowed = validateMetadata(validFrontMatter(), { allowedColumns: ['乙栏目'], allowedSources: ['媒体Y'] });
  assert.ok(codes(allowed.issues).includes('DISALLOWED_COLUMN'));
  assert.ok(codes(allowed.issues).includes('DISALLOWED_SOURCE'));

  const yearRange = validateMetadata(validFrontMatter({ date: '1980-01-01' }));
  assert.ok(codes(yearRange.issues).includes('INVALID_DATE'));
});

test('parseDocument integrates filename, encoding, front matter and metadata', () => {
  const dir = copyFixtureToTemp('bom');
  try {
    const fromCopy = parseDocument(fixturePath('bom', '2026BOM栏目：带BOM内容-媒体X.md'), { fromFile: true });
    assert.equal(fromCopy.ok, true);
    const bomDoc = parseDocument(readFixtureBytes('bom', '2026BOM栏目：带BOM内容-媒体X.md'), {
      path: '2026BOM栏目：带BOM内容-媒体X.md',
      fromFile: false,
    });
    assert.equal(bomDoc.ok, true);
    assert.equal(bomDoc.bom, 'UTF-8');
    assert.equal(bomDoc.metadata.title, '带BOM内容');
    assert.deepEqual(bomDoc.errors, []);

    const fromFile = parseDocument(fixturePath('bom', '2026BOM栏目：带BOM内容-媒体X.md'));
    assert.equal(fromFile.ok, true);
    assert.equal(fromFile.metadata.date, '2026-02-20');

    const emptyDoc = parseDocument(readFixtureBytes('empty-file', '2026空文件栏目：空内容-媒体X.md'), {
      path: '2026空文件栏目：空内容-媒体X.md',
      fromFile: false,
    });
    assert.equal(emptyDoc.ok, false);
    assert.ok(codes(emptyDoc.errors).includes('EMPTY_FILE'));

    const invalidUtf8 = parseDocument(Buffer.from([0xff, 0xfe, 0x41]), {
      path: '2026栏目：主题-媒体.md',
      fromFile: false,
    });
    assert.equal(invalidUtf8.ok, false);
    assert.ok(codes(invalidUtf8.errors).includes('UNSUPPORTED_ENCODING'));
    assert.equal(invalidUtf8.frontMatter.hasFrontMatter, false);

    assert.throws(
      () => parseDocument('不存在的路径.md', { fromFile: true }),
      (err) => err instanceof ValidationError && err.code === 'FILE_READ_FAILED',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('parseDocument detects blank body after Front Matter and identity key composition', () => {
  const doc = parseDocument('---\ntitle: 主题A\ndate: 2026-01-01\ncolumn: 甲栏目\nkeywords: 词一|词二\nsource: 媒体X\n---\n\n  \n', {
    path: '2026甲栏目：主题A-媒体X.md',
    fromFile: false,
  });
  assert.ok(codes(doc.issues).includes('BLANK_CONTENT'));
  assert.equal(doc.identityKey, '2026-01-01|甲栏目|主题A|媒体X');

  const issue = createIssue('INVALID_DATE', { message: 'bad date', field: 'date', line: 2 });
  assert.equal(issue.category, 'metadata');
  assert.equal(issue.severity, 'error');
});
