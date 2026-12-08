// Run: node --test src/lib/published-insights.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeInsights, toArticle, toCard } from "./published-insights.mjs";

const row = (changes) => ({
  slug: "a", category: "企业聚焦", title: "标题", excerpt: "摘要", date: "2026.05.02", standfirst: "", body: [], sections: [],
  imageUrl: "/images/insights/a.webp", ...changes,
});

test("an article reads as lead, then each heading with its text", () => {
  const article = toArticle(row({
    standfirst: "导语。",
    sections: [{ heading: "", paragraphs: ["开场。"] }, { heading: "第一节", paragraphs: ["内容。", "• 要点"] }],
  }));

  assert.deepEqual(article.body, ["导语。", "开场。", "## 第一节", "内容。", "• 要点"]);
  assert.deepEqual(article.bodyEn, article.body);
});

test("an article without headings keeps its plain lines", () => {
  assert.deepEqual(toArticle(row({ body: ["一段。", "### 小标题"] })).body, ["一段。", "### 小标题"]);
});

test("the English fields repeat the Chinese, and the address is this website's article page", () => {
  const article = toArticle(row({ category: "" }));

  assert.equal(article.href, "/insights/a");
  assert.equal(article.titleEn, "标题");
  assert.equal(article.excerptEn, "摘要");
  assert.equal(article.category, "企业聚焦");
  assert.equal(article.categoryEn, "企业聚焦");
  assert.equal(article.image, "/images/insights/a.webp");
});

test("a card carries no article text, so list pages stay light", () => {
  const card = toCard(row({ body: ["很长的内容"] }));

  assert.deepEqual([card.body, card.bodyEn], [[], []]);
  assert.equal(card.title, "标题");
});

test("a card loads the small photo, the article page the full one", () => {
  const published = row({ imageSmall: "/images/insights/a-640.webp" });

  assert.equal(toCard(published).image, "/images/insights/a-640.webp");
  assert.equal(toArticle(published).image, "/images/insights/a.webp");
  assert.equal(toCard(row({})).image, "/images/insights/a.webp");
});

test("built-in and published cards are listed newest first, and a built-in address wins", () => {
  const curated = [{ href: "/insights/old", date: "2025.01.01" }, { href: "/insights/mid", date: "2026.01.01" }];
  const published = [
    { href: "/insights/new", date: "2026.05.02" },
    { href: "/insights/mid", date: "2026.09.09" },
    { href: "/insights/same-day-later", date: "2025.01.01" },
  ];

  assert.deepEqual(mergeInsights(curated, published).map((i) => i.href), [
    "/insights/new", "/insights/mid", "/insights/old", "/insights/same-day-later",
  ]);
});

test("with nothing published the built-in cards keep their own order", () => {
  const curated = [{ href: "/insights/old", date: "2025.01.01" }, { href: "/insights/mid", date: "2026.01.01" }];

  assert.deepEqual(mergeInsights(curated, []), curated);
});
