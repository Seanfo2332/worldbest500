import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { extractSourceImageUrls, downloadSourceImage, resolveSourceImages } from "./source-images.mjs";

const photo = "https://publisher.example/photos/founder.jpg";
const source = "https://publisher.example/story";
const body = "A detailed source article about a company and its founder. ".repeat(15);
const raster = await sharp({ create: { width: 800, height: 450, channels: 3, background: "#54839b" } }).jpeg().toBuffer();

function harness(t, doc, responses = {}) {
  const uploads = [];
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    const reply = responses[url];
    return reply ? new Response(reply.body, { status: reply.status ?? 200, headers: { "content-type": reply.type } }) : new Response("missing", { status: 404 });
  });
  const upload = async (buffer, contentType) => { uploads.push({ buffer, options: { contentType } }); return "https://storage.example/photo.jpg"; };
  return {
    extract: () => extractSourceImageUrls(doc, source),
    image: {
      fetchAndUploadSourceImage: async (url, pageUrl) => { const photo = await downloadSourceImage(url, pageUrl); return photo ? upload(photo.buffer, photo.contentType) : null; },
      resolveSourceArticleImage: (urls, pageUrl) => resolveSourceImages(urls, pageUrl, upload),
    },
    uploads, requests,
  };
}

test("a favicon in metadata does not hide the real article photo", async (t) => {
  const h = harness(t, { metadata: { title: "Founder", ogImage: "/favicon.ico" }, markdown: `${body}\n![Founder](${photo})`, html: `<article><img src="${photo}"></article>` });
  const result = h.extract();
  assert.equal(result[0], photo);
});

test("an SVG logo falls back to article photos, excluding authors and related stories", async (t) => {
  const h = harness(t, { metadata: { title: "Founder", ogImage: "/logo.svg" }, markdown: body,
    html: `<header><img src="/logo.png"></header><article><a href="/author/amy"><img src="/amy.jpg"></a><img data-src="/photos/founder.jpg" src="data:image/gif;base64,R0l"><aside><img src="/unrelated.jpg"></aside></article>` });
  const result = h.extract();
  assert.equal(result[0], photo);
  assert.ok(!result.some(url => /amy|unrelated|logo/.test(url)));
});

test("a source article photograph wins over a generated social title card", async (t) => {
  const h = harness(t, { metadata: { title: "Founder", ogImage: "/api/og/article?slug=founder" }, markdown: body, html: `<article><img src="${photo}"></article>` });
  assert.equal(h.extract()[0], photo);
});

test("logo in a news photo filename is not mistaken for the publisher logo", async (t) => {
  const url = "https://publisher.example/uploads/scp-foundation-logo.jpg";
  const h = harness(t, { metadata: { title: "SCP Foundation", ogImage: url }, markdown: body });
  assert.equal(h.extract()[0], url);
});

test("AVIF source photographs are decoded and saved as browser-compatible images", async (t) => {
  const avif = await sharp(raster).avif({ effort: 0 }).toBuffer();
  const h = harness(t, {}, { [photo]: { body: avif, type: "image/avif" } });
  assert.ok(await h.image.fetchAndUploadSourceImage(photo, source));
  assert.equal(h.uploads[0].options.contentType, "image/jpeg");
});

test("a failed primary photo tries the next source photo before giving up", async (t) => {
  const h = harness(t, {}, { [photo]: { body: raster, type: "image/jpeg" } });
  const result = await h.image.resolveSourceArticleImage(["https://publisher.example/broken.jpg", photo], source);
  assert.ok(result);
  assert.equal(h.uploads.length, 1);
  assert.equal(h.requests.at(-1).options.headers.Referer, source);
});

test("invalid images and tracking pixels are never uploaded", async (t) => {
  const tiny = await sharp({ create: { width: 1, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  for (const body of [Buffer.from("<html>Access denied</html>"), tiny]) {
    const h = harness(t, {}, { [photo]: { body, type: "image/png" } });
    assert.equal(await h.image.fetchAndUploadSourceImage(photo, source), null);
    assert.equal(h.uploads.length, 0);
  }
});

test("missing source photos do not manufacture an AI image for a scraped article", async (t) => {
  const h = harness(t, {});
  assert.equal(await h.image.resolveSourceArticleImage([], source), null);
  assert.equal(h.uploads.length, 0);
});
