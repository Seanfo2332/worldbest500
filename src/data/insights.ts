export interface InsightEntry {
  category: string;
  categoryEn: string;
  title: string;
  titleEn: string;
  date: string;
  href: string;
  image: string;
  /** Short summary used on cards and as the SEO meta description. */
  excerpt: string;
  excerptEn: string;
  /** Full multi-paragraph article body, rendered on the article detail page. */
  body: string[];
  bodyEn: string[];
}

/**
 * The articles that used to be written here (2025-trends, ai-reshapes-industry, apple-moat, energy-transition)
 * are /admin records since 2026-12-09 (content/insights), with their English version; every article is managed
 * in /admin now. The list stays for the type and for any article that is ever written into the code again.
 */
export const insights: InsightEntry[] = [];
