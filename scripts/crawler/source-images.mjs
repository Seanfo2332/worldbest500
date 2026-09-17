import { load } from "cheerio";
import sharp from "sharp";

// Kept identical in the six independently deployed crawlers. Tests exercise the caller too.
const MAX_BYTES = 12 * 1024 * 1024;
const MAX_CANDIDATES = 8;
const EXCLUDED_CONTEXT = /author|byline|related|recommend|popular|sidebar|social|newsletter|spotlight|advert|article_keep/i;

/** @param {unknown} value @param {string} pageUrl @returns {string|null} */
function imageUrl(value, pageUrl) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.replaceAll("&amp;", "&").trim(), pageUrl);
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return null;
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[::1\])/i.test(url.hostname)) return null;
    const path = decodeURIComponent(url.pathname);
    const filename = path.split("/").at(-1) ?? "";
    if (/\.(svg|ico)$/i.test(path) || /\/(api\/og|opengraph-image)(\/|$)/i.test(path)) return null;
    // Do not reject editorial filenames such as scp-foundation-logo.jpg.
    if (/^(?:logo(?:[-_.].*)?|favicon.*|(?:default|placeholder|fallback|no[-_]?image|loading|pixel|spacer|share|social|og)(?:[-_].*)?)\.(?:png|jpe?g|webp|gif|avif)$/i.test(filename)) return null;
    if (/\/(?:logo|logos|icons|avatars|wordpress-popular-posts)\//i.test(path)) return null;
    url.hash = "";
    return url.href;
  } catch { return null; }
}

/**
 * @param {{metadata?: Record<string, unknown>, html?: string, rawHtml?: string, markdown?: string, images?: string[]}} doc
 * @param {string} pageUrl
 * @returns {string[]}
 */
export function extractSourceImageUrls(doc, pageUrl) {
  const candidates = [];
  const add = value => {
    const url = imageUrl(value, pageUrl);
    if (url && !candidates.includes(url)) candidates.push(url);
  };
  const $ = load(doc.html || doc.rawHtml || "");
  const metadata = doc.metadata ?? {};
  for (const key of ["ogImage", "og:image", "twitter:image", "twitterImage"]) {
    const values = Array.isArray(metadata[key]) ? metadata[key] : [metadata[key]];
    values.forEach(add);
  }
  $('meta[property="og:image"], meta[name="twitter:image"]').each((_, el) => add($(el).attr("content")));

  // Only article schema images, never an Organization's publisher logo.
  const schemaImages = value => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(schemaImages); return; }
    if (/Article|BlogPosting|NewsArticle/i.test(String(value["@type"]))) {
      const images = Array.isArray(value.image) ? value.image : [value.image];
      for (const entry of images) add(typeof entry === "string" ? entry : entry?.url ?? entry?.contentUrl);
    }
    if (value["@graph"]) schemaImages(value["@graph"]);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try { schemaImages(JSON.parse($(el).text())); } catch { /* Some publishers emit invalid JSON-LD. */ }
  });

  // Source article containers prevent unrelated recommendations from becoming the cover.
  let content = $("[itemprop='articleBody'], .post-sec, .article-content, .entry-content, .story-content").first();
  if (!content.length) content = $("article").first();
  if (!content.length) content = $("main").first();
  if (!content.length) content = $("body"); // Firecrawl's cleaned fragment may have no wrapper.
  content.find("img, picture source").each((_, el) => {
    const node = $(el);
    const ancestors = node.parents().addBack();
    if (ancestors.toArray().some(parent => {
      const element = $(parent);
      return element.is("nav, aside, footer") || EXCLUDED_CONTEXT.test(`${element.attr("class") ?? ""} ${element.attr("id") ?? ""}`);
    })) return;
    if (/\/authors?\//i.test(node.closest("a").attr("href") ?? "")) return;
    const width = Number(node.attr("width"));
    const height = Number(node.attr("height"));
    if ((width > 0 && width < 200) || (height > 0 && height < 140)) return;
    const srcset = node.attr("data-srcset") || node.attr("srcset") || "";
    const variants = [...srcset.matchAll(/(\S+)\s+(\d+(?:\.\d+)?)[wx](?:\s*,|$)/g)].sort((a, b) => Number(b[2]) - Number(a[2]));
    for (const attr of ["data-original", "data-src", "data-lazy-src"]) add(node.attr(attr));
    variants.forEach(match => add(match[1]));
    add(node.attr("src"));
  });

  // Markdown is ordered; Firecrawl's images array is not (often starts with a sidebar).
  // Use these only when no usable metadata/body image was found.
  if (!candidates.length) {
    for (const match of (doc.markdown ?? "").matchAll(/!\[[^\]]*\]\(\s*<?([^\s>]+?)(?:>|\s+["'][^\n]*?["'])?\s*\)/g)) add(match[1]);
  }
  if (!candidates.length) (doc.images ?? []).forEach(add);
  return candidates.slice(0, MAX_CANDIDATES);
}

/**
 * Download and decode the actual photo. AVIF and other supported raster formats are saved
 * as JPEG so the bucket and all six frontends use the same well-supported format.
 * @param {string} url
 * @param {string} [pageUrl]
 * @returns {Promise<{buffer: Buffer, contentType: string}|null>}
 */
export async function downloadSourceImage(url, pageUrl) {
  if (!imageUrl(url, pageUrl || url)) return null;
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        ...(pageUrl ? { Referer: pageUrl } : {}),
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok || !response.body) return null;
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (type && !/^image\/(jpeg|jpg|png|webp|gif|avif|heif|heic)$/.test(type) && type !== "application/octet-stream") return null;
    if (Number(response.headers.get("content-length")) > MAX_BYTES) { await response.body.cancel(); return null; }
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) { await reader.cancel(); return null; }
      chunks.push(Buffer.from(value));
    }
    const input = Buffer.concat(chunks);
    const decoded = sharp(input, { limitInputPixels: 40_000_000 });
    const meta = await decoded.metadata();
    if (!meta.width || !meta.height || meta.width < 240 || meta.height < 140 || meta.width * meta.height < 80_000) return null;
    if (!["jpeg", "png", "webp", "gif", "heif", "avif"].includes(meta.format ?? "")) return null;
    const buffer = await decoded.rotate().resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer();
    return { buffer, contentType: "image/jpeg" };
  } catch (error) {
    console.warn(`[crawler] source photo could not be decoded: ${error instanceof Error ? error.message : "unknown error"}`);
    return null;
  }
}

/**
 * @param {string[]} urls
 * @param {string} pageUrl
 * @param {(buffer: Buffer, contentType: string) => Promise<string|null>} upload
 * @returns {Promise<string|null>}
 */
export async function resolveSourceImages(urls, pageUrl, upload) {
  for (const url of urls.slice(0, MAX_CANDIDATES)) {
    const photo = await downloadSourceImage(url, pageUrl);
    if (!photo) continue;
    const stored = await upload(photo.buffer, photo.contentType);
    if (stored) return stored;
  }
  console.warn("[crawler] No usable source photo; article will not be published with an AI substitute.");
  return null;
}
