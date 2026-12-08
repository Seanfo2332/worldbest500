import { Fragment } from "react";
import { toBlocks } from "@/lib/article-blocks.mjs";

/** Paragraphs, headings and bullet lists, as typed in the article editor. */
export function ArticleBlocks({ lines }: { lines: string[] }) {
  return toBlocks(lines).map((block, index) => (
    <Fragment key={index}>
      {block.type === "list" ? (
        <ul className="list-disc space-y-2 pl-6">
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{item}</li>
          ))}
        </ul>
      ) : block.type === "title" ? (
        <h2 className="font-serif-cn pt-4 text-xl font-bold text-ivory md:text-2xl">{block.text}</h2>
      ) : block.type === "heading" ? (
        <h3 className="font-serif-cn pt-2 text-base font-bold text-ivory md:text-lg">{block.text}</h3>
      ) : (
        <p>{block.text}</p>
      )}
    </Fragment>
  ));
}
