import { normalizeTarget, wikiMatches } from "./wiki";
import {
  blocks,
  flatten,
  type ContentBlock,
  type Inline,
} from "../editor/blocks";

// Replace only source spans that were indexed as wiki links. Never rewrite code or ordinary links.
export function retarget(
  rows: ContentBlock[],
  oldTitle: string,
  title: string,
  id: number,
  unique: boolean,
) {
  const copy = structuredClone(rows),
    key = normalizeTarget(oldTitle),
    stable = "#" + id;
  let changed = false;
  function rewrite(parts: Inline) {
    const values = parts.map((p) =>
      p.type === "text" && !p.styles.code ? p.text : "\n",
    );
    const joined = values.join("");
    for (const m of [...wikiMatches(joined)].reverse()) {
      const target = normalizeTarget(m[1]);
      if (!(unique && target === key) && target !== stable) continue;
      const label =
        m[2] && m[2] !== oldTitle
          ? m[2]
          : target === stable && !m[2]
            ? ""
            : title.replace(/[\[\]\n]/g, " ").trim();
      const replacement = "[[" + stable + (label ? "|" + label : "") + "]]";
      if (m[0] === replacement) continue;
      let start = 0;
      for (const [i, p] of parts.entries()) {
        const end = start + values[i].length;
        if (
          p.type === "text" &&
          end > m.index &&
          start < m.index + m[0].length
        ) {
          p.text =
            p.text.slice(0, Math.max(0, m.index - start)) +
            (m.index >= start ? replacement : "") +
            p.text.slice(m.index + m[0].length - start);
          changed = true;
        }
        start = end;
      }
    }
  }
  for (const b of flatten(copy)) {
    if (b.type === "codeBlock") continue;
    const c = b.content;
    if (typeof c === "string") {
      const t = { type: "text" as const, text: c, styles: {} };
      rewrite([t]);
      b.content = t.text;
    } else if (Array.isArray(c)) rewrite(c);
    else if (c)
      for (const row of c.rows)
        for (const cell of row.cells)
          rewrite(Array.isArray(cell) ? cell : cell.content);
  }
  return changed ? blocks.parse(copy) : undefined;
}
