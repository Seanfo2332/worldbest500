// Run: node --test src/lib/article-blocks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { toBlocks } from "./article-blocks.mjs";

test("draws section headings, small headings, lists and paragraphs", () => {
  assert.deepEqual(toBlocks(["Intro.", "## Big", "### Small", "• First", "• Second", "After - with a dash."]), [
    { type: "paragraph", text: "Intro." },
    { type: "title", text: "Big" },
    { type: "heading", text: "Small" },
    { type: "list", items: ["First", "Second"] },
    { type: "paragraph", text: "After - with a dash." },
  ]);
});

test("a heading ends a list, and nothing gives nothing", () => {
  assert.deepEqual(toBlocks(["• A", "## B", "• C"]), [
    { type: "list", items: ["A"] },
    { type: "title", text: "B" },
    { type: "list", items: ["C"] },
  ]);
  assert.deepEqual(toBlocks([]), []);
});
