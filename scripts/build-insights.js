'use strict';
// Runs at every deployment: turns content/insights/*.json (saved by /admin) into the one file the public
// article pages read (site.published.file). A damaged article file stops the deployment, so the
// previous version of the website stays online instead of an article quietly disappearing.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseRecord, newestFirst } = require('../api/_lib/articles.js');
const site = require('../api/_lib/site.js');

const BIG_HEADING = /^#{1,2}\s+/;
const SMALL_HEADING = /^###\s+/;
const BULLET = /^[-*•]\s+/;

// The article page draws "### " as a small heading and "• " as a bullet.
function pageLine(line) {
  if (SMALL_HEADING.test(line)) return line.replace(SMALL_HEADING, '### ');
  return BULLET.test(line) ? line.replace(BULLET, '• ') : line;
}

function layOut(content) {
  const lines = String(content).split('\n').map((line) => line.trim()).filter(Boolean);
  if (!lines.some((line) => BIG_HEADING.test(line))) return { body: lines.map(pageLine), sections: [] };
  const sections = [];
  for (const line of lines) {
    if (BIG_HEADING.test(line)) sections.push({ heading: line.replace(BIG_HEADING, ''), paragraphs: [] });
    else {
      if (sections.length === 0) sections.push({ heading: '', paragraphs: [] });
      sections[sections.length - 1].paragraphs.push(pageLine(line));
    }
  }
  return { body: [], sections: sections.filter((section) => section.paragraphs.length > 0) };
}

const webAddress = (value) => (typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null);
const plainText = (value) => (typeof value === 'string' ? value.trim() : '');
// A file of this website: one leading slash (two would name another server), no query.
const ownFile = (value) => (typeof value === 'string' && /^\/(?!\/)[A-Za-z0-9._\/-]+$/.test(value) ? value : null);
// A page of this website: one leading slash (two would name another server).
const ownPage = (value) => (typeof value === 'string' && /^\/(?!\/)[A-Za-z0-9._~/?=&#-]*$/.test(value) ? value : null);

// The public sources an article was compiled from; only ordinary web addresses are kept.
function sourcesOf(record) {
  if (!Array.isArray(record.sources)) return [];
  return record.sources
    .map((source) => ({
      publisher: plainText(source && source.publisher),
      title: plainText(source && source.title),
      url: webAddress(source && source.url),
      ...(plainText(source && source.date) ? { date: plainText(source.date) } : {}),
    }))
    .filter((source) => source.title && source.url);
}

// "Further reading" links under the article; only pages of this website or ordinary web addresses.
function linksOf(record) {
  if (!Array.isArray(record.links)) return [];
  return record.links
    .map((link) => ({ label: plainText(link && link.label), href: ownPage(link && link.href) || webAddress(link && link.href) }))
    .filter((link) => link.label && link.href);
}

// The English version of an article imported with one (a two-language website). It describes the Chinese text it
// was translated from by a fingerprint, and is shown only while the Chinese title and text are still that text:
// once they are edited in /admin, the English page falls back to the Chinese, as for every article from /admin.
function englishOf(record) {
  const english = record.english;
  if (!english || typeof english !== 'object') return null;
  const now = crypto.createHash('sha1').update([record.title, record.body].join(String.fromCharCode(10))).digest('hex');
  if (english.of !== now) return null;
  const body = Array.isArray(english.body) ? english.body.map(plainText).filter(Boolean) : [];
  const title = plainText(english.title);
  return title && body.length ? { category: plainText(english.category), title, excerpt: plainText(english.excerpt), body } : null;
}

function toPublicArticle(record) {
  const source = record.source || {};
  return {
    slug: record.slug,
    category: record.category || '',
    title: record.title,
    excerpt: record.summary || '',
    metaTitle: record.metaTitle || record.title,
    metaDescription: record.metaDescription || record.summary || '',
    date: String(record.published || '').replace(/-/g, '.'),
    standfirst: record.standfirst || '',
    ...layOut(record.body),
    faqItems: Array.isArray(record.faq) ? record.faq : [],
    table: record.table || null,
    imageUrl: record.image.src,
    imageSmall: record.image.small,
    imageAlt: record.image.alt || record.title,
    sourceUrl: webAddress(source.url),
    sourceName: source.name || null,
    sources: sourcesOf(record),
    links: linksOf(record),
    // How the older articles' pages were drawn (see KEPT_EXTRAS in api/_lib/articles.js).
    deck: Boolean(record.page && record.page.deck === true),
    illustration: Boolean(record.page && record.page.illustration === true),
    ogImage: ownFile(record.page && record.page.ogImage),
    english: englishOf(record),
  };
}

function readRecords(root) {
  const directory = path.join(root, 'content', 'insights');
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter((name) => name.endsWith('.json')).map((name) => {
    const record = parseRecord(fs.readFileSync(path.join(directory, name), 'utf8'));
    if (!record || !record.title || !record.body) throw new Error(`Damaged article file: ${name}`);
    return record;
  });
}

function build(root = path.resolve(__dirname, '..')) {
  const articles = readRecords(root)
    .sort(newestFirst)
    .map(toPublicArticle);
  const { file, global: variable } = site.published;
  const data = JSON.stringify(articles);
  const note = '// Made by scripts/build-insights.js. Do not edit: change articles in /admin.';
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), variable ? `${note}\nwindow.${variable} = ${data};\n` : `${data}\n`);
  return articles.length;
}

module.exports = { build, toPublicArticle };

if (require.main === module) console.log(`Built ${build()} published article(s).`);
