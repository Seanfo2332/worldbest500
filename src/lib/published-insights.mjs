// Turns the rows written by scripts/build-insights.js into what the pages use. Published articles are
// Chinese-only: every English field repeats the Chinese text, so the bilingual components need no
// special case.

/**
 * @typedef {{ heading: string, paragraphs: string[] }} PublishedSection
 * @typedef {{ slug: string, category: string, title: string, excerpt: string, date: string,
 *   standfirst: string, body: string[], sections: PublishedSection[], imageUrl: string,
 *   imageSmall?: string }} PublishedRow
 */

const DEFAULT_CATEGORY = "企业聚焦";

/**
 * The lead, then each section as a "## " heading line and its text. Text typed before the first
 * heading has none of its own.
 * @param {PublishedRow} row @returns {string[]}
 */
function bodyLines(row) {
  const text =
    row.sections.length === 0
      ? row.body
      : row.sections.flatMap((s) => [...(s.heading ? [`## ${s.heading}`] : []), ...s.paragraphs]);
  return [row.standfirst, ...text].filter(Boolean);
}

/** @param {PublishedRow} row @param {string[]} body */
function toEntry(row, body) {
  const category = row.category || DEFAULT_CATEGORY;
  return {
    href: `/insights/${row.slug}`,
    category,
    categoryEn: category,
    title: row.title,
    titleEn: row.title,
    date: row.date,
    excerpt: row.excerpt,
    excerptEn: row.excerpt,
    body,
    bodyEn: body,
    image: row.imageUrl,
  };
}

/** @param {PublishedRow} row The whole article, for its own page. */
export function toArticle(row) {
  return { slug: row.slug, ...toEntry(row, bodyLines(row)) };
}

/** @param {PublishedRow} row A list card: no article text, and the small photo when there is one. */
export function toCard(row) {
  return { ...toEntry(row, []), image: row.imageSmall || row.imageUrl };
}

/**
 * Built-in and published cards, newest first. A built-in address wins over a published one.
 * @template {{ href: string, date: string }} T
 * @param {T[]} curated
 * @param {T[]} published
 * @returns {T[]}
 */
export function mergeInsights(curated, published) {
  if (published.length === 0) return curated;
  const taken = new Set(curated.map((item) => item.href));
  return [...curated, ...published.filter((item) => !taken.has(item.href))].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
}
