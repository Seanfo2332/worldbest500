"use client";

import { useLanguage } from "@/context/LanguageContext";
import type { InsightEntry } from "@/data/insights";
import { PageHero } from "./PageHero";
import { Insights } from "./Insights";

export function InsightsIndexContent({ items }: { items: InsightEntry[] }) {
  const { t } = useLanguage();

  return (
    <>
      <PageHero
        eyebrow={t("footer.col4.title")}
        title={t("insights.heading")}
        subtitle={t("insightspage.subtitle")}
      />
      <Insights items={items} variant="index" />
    </>
  );
}
