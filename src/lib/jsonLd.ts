// Search-engine data (JSON-LD) is written straight into a <script> tag, and article text is typed by
// people. JSON.stringify leaves "<" alone, so a title containing "</script>" would end the tag and
// run whatever follows.

// The JSON escape for "<", built from the backslash's character code so no editor turns it back
// into the character itself.
const ESCAPED_LESS_THAN = `${String.fromCharCode(92)}u003c`;

export function jsonLdHtml(value: unknown): string {
  return JSON.stringify(value).split("<").join(ESCAPED_LESS_THAN);
}
