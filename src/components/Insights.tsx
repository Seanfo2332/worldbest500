"use client";

import type { InsightEntry } from "@/data/insights";
import { InsightsGrid } from "./InsightsGrid";

// The list cards come from the server page (src/lib/publishedInsights.ts): the built-in insights
// merged with the articles saved in /admin, newest first.
//
// variant: "home" shows the full header (heading + "View All Insights →" CTA to /insights);
// "index" is the /insights page itself, where PageHero already carries the heading and a
// "View All" link would just point back to the current page (the reported dead link).
//
// limit: max cards to render. The homepage passes 6 — exactly two full rows of the 3-col desktop
// grid (3x2), so it never shows a ragged trailing row and never grows unbounded.
// /insights passes no limit: it is the archive, and capping it would orphan older pieces.
export function Insights({
  items,
  variant = "home",
  limit,
}: {
  items: InsightEntry[];
  variant?: "home" | "index";
  limit?: number;
}) {
  const visible = typeof limit === "number" ? items.slice(0, limit) : items;

  return (
    <section className="border-b border-hairline px-6 py-20 md:px-10">
      <div className="mx-auto max-w-7xl">
        <InsightsGrid insights={visible} variant={variant} />
      </div>
    </section>
  );
}
