import rows from "@/data/published-insights.json";
import { insights as curated, type InsightEntry } from "@/data/insights";
import type { Article } from "./articles";
import { mergeInsights, toArticle, toCard, type PublishedRow } from "./published-insights.mjs";

// The articles saved in /admin. The file is made at every build by scripts/build-insights.js.
// Only server pages may import this: a client component would send every article to every visitor.
const published = rows as unknown as PublishedRow[];

/** Built-in and published list cards, newest first, without article text. */
export function allInsightCards(): InsightEntry[] {
  const builtIn = curated.map((item) => ({ ...item, body: [], bodyEn: [] }));
  return mergeInsights(builtIn, published.map(toCard));
}

export function publishedSlugs(): string[] {
  return published.map((row) => row.slug);
}

export function findPublishedArticle(slug: string): Article | null {
  const row = published.find((item) => item.slug === slug);
  return row ? toArticle(row) : null;
}
