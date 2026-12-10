import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { jsonLdHtml } from "@/lib/jsonLd";
import type { Lang } from "@/lib/i18n";
import { buildLocaleMetadata, SITE_URL } from "@/lib/metadata";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { ArticleDetail, type RelatedItem } from "@/components/ArticleDetail";
import { findArticleBySlug, getAllArticleSlugs, getRelatedArticles } from "@/lib/articles";
import { allInsightCards, findPublishedArticle, publishedSlugs } from "@/lib/publishedInsights";

const RELATED_COUNT = 3;

/** The newest other insights (all managed in /admin), then the cover stories. */
function relatedTo(slug: string): RelatedItem[] {
  const insights = allInsightCards()
    .map((card) => ({ ...card, slug: card.href.replace(/^\/insights\//, "") }))
    .filter((card) => card.slug !== slug);
  const pick = ({ slug: s, category, categoryEn, title, titleEn }: RelatedItem): RelatedItem => ({ slug: s, category, categoryEn, title, titleEn });
  return [...insights, ...getRelatedArticles(slug, RELATED_COUNT)].slice(0, RELATED_COUNT).map(pick);
}

// Every article is known when the website is built (saving in /admin starts a new build), so all
// pages are pre-rendered and any other address is "not found".
export const dynamicParams = false;

export function generateStaticParams() {
  return [...new Set([...getAllArticleSlugs(), ...publishedSlugs()])].map((slug) => ({ slug }));
}

// A built-in piece wins over a saved article with the same address.
function findAnyArticle(slug: string) {
  return findArticleBySlug(slug) ?? findPublishedArticle(slug);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  const article = findAnyArticle(slug);
  if (!article) return {};

  const isEn = lang === "en";
  const resolvedLang: Lang = isEn ? "en" : "zh";
  return {
    title: `${isEn ? article.titleEn : article.title} · World Best 500`,
    description: isEn ? article.excerptEn : article.excerpt,
    ...buildLocaleMetadata(resolvedLang, `/insights/${slug}`),
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  const article = findAnyArticle(slug);

  if (!article) {
    notFound();
  }

  const isEn = lang === "en";
  const prefix = isEn ? "/en" : "";

  // Article JSON-LD so search/AI answer engines can surface this as a
  // proper article, not just an unstructured page.
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: isEn ? article.titleEn : article.title,
    description: isEn ? article.excerptEn : article.excerpt,
    // Uploaded photos already have a full address; the built-in ones are paths on this website.
    image: new URL(article.image, SITE_URL).toString(),
    datePublished: article.date.replaceAll(".", "-"),
    author: {
      "@type": "Organization",
      name: "World Best 500",
    },
    publisher: {
      "@type": "Organization",
      name: "World Best 500",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/logo.png`,
      },
    },
    mainEntityOfPage: `${SITE_URL}${prefix}/insights/${slug}`,
  };

  return (
    <div className="flex flex-1 flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(articleSchema) }}
      />
      <Header />
      <main className="flex-1">
        <ArticleDetail article={article} related={relatedTo(slug)} />
      </main>
      <Footer />
    </div>
  );
}
