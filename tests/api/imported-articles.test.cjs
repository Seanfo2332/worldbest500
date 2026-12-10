'use strict';
// The 4 bilingual insights that used to be written into src/data/insights.ts are /admin records since 2026-12-09.
// Their English version shows only while their Chinese title and text are unchanged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const articles = require('../../api/_lib/articles.js');
const site = require('../../api/_lib/site.js');
const { toPublicArticle } = require('../../scripts/build-insights.js');

const root = path.resolve(__dirname, '..', '..');
const OLDER = ['2025-trends', 'ai-reshapes-industry', 'apple-moat', 'energy-transition'];
const recordOf = (slug) => articles.parseRecord(fs.readFileSync(path.join(root, 'content', 'insights', `${slug}.json`), 'utf8'));
const NOW = new Date('2026-12-10T02:00:00Z');

test('the 4 older insights are valid records with both photos; only the cover stories stay reserved', () => {
  for (const slug of OLDER) {
    const record = recordOf(slug);
    assert.ok(record, slug);
    for (const webPath of [record.image.src, record.image.small]) assert.ok(fs.existsSync(path.join(root, site.imageDirectory, path.basename(webPath))), webPath);
    for (const field of ['title', 'summary', 'metaTitle', 'metaDescription']) assert.ok(Array.from(record[field]).length <= site.limits[field], `${slug} ${field}`);
    assert.ok(record.english.title && record.english.body.length >= 1, `${slug} English`);
  }
  assert.deepEqual([...site.builtinSlugs].sort(), ['apple-ecosystem-moat', 'saudi-aramco-low-carbon', 'tsmc-supply-chain']);
});

test('their English version is published while the Chinese title and text are the ones it translates', () => {
  for (const slug of OLDER) {
    const record = recordOf(slug);
    assert.deepEqual(toPublicArticle(record).english, {
      category: record.english.category, title: record.english.title, excerpt: record.english.excerpt, body: record.english.body,
    }, slug);
  }
});

test('an edit keeps the English part, but once the Chinese text changes the English page falls back to the Chinese', () => {
  const existing = recordOf(OLDER[0]);
  const same = { title: existing.title, content: existing.body, summary: '新的摘要', metaTitle: '', metaDescription: '', slug: '', photo: null };
  const unchanged = articles.planUpdate({ input: same, existing, now: NOW }).record;
  assert.deepEqual(unchanged.english, existing.english);
  assert.ok(toPublicArticle(unchanged).english, 'a new summary alone keeps the English version');
  const edited = articles.planUpdate({ input: { ...same, content: `${existing.body}\n新加的一段。` }, existing, now: NOW }).record;
  assert.deepEqual(edited.english, existing.english, 'the record keeps it');
  assert.equal(toPublicArticle(edited).english, null, 'but it is no longer shown');
  const retitled = articles.planUpdate({ input: { ...same, title: '新的标题' }, existing, now: NOW }).record;
  assert.equal(toPublicArticle(retitled).english, null);
});

test('an article written in /admin has no English version', () => {
  assert.equal(toPublicArticle({ ...recordOf(OLDER[0]), english: undefined }).english, null);
  assert.equal(toPublicArticle({ ...recordOf(OLDER[0]), english: { of: 'not-this-text', title: 'X', body: ['Y'] } }).english, null);
});
