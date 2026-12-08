// Turns an article's lines into what the page draws. "## " marks a section heading (added when the
// sections are flattened, see published-insights.mjs); the article editor saves a small heading as
// "### text" and a bullet point as "• text".

/**
 * @typedef {{ type: "paragraph" | "title" | "heading", text: string } | { type: "list", items: string[] }} ArticleBlock
 */

const BULLET = "• ";
const HEADINGS = /** @type {const} */ ([
  ["### ", "heading"],
  ["## ", "title"],
]);

/** @param {string} line @returns {ArticleBlock} */
function toSingleBlock(line) {
  const heading = HEADINGS.find(([prefix]) => line.startsWith(prefix));
  return heading ? { type: heading[1], text: line.slice(heading[0].length) } : { type: "paragraph", text: line };
}

/** @param {string[]} lines @returns {ArticleBlock[]} neighbouring bullets become one list */
export function toBlocks(lines) {
  return lines.reduce((blocks, line) => {
    if (!line.startsWith(BULLET)) return [...blocks, toSingleBlock(line)];
    const item = line.slice(BULLET.length);
    const last = blocks.at(-1);
    return last?.type === "list"
      ? [...blocks.slice(0, -1), { type: "list", items: [...last.items, item] }]
      : [...blocks, { type: "list", items: [item] }];
  }, /** @type {ArticleBlock[]} */ ([]));
}
