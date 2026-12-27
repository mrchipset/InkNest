import type Database from "better-sqlite3";
import {
  blocks,
  flatten,
  type ContentBlock,
  type Inline,
} from "../editor/blocks";

export function plain(b: ContentBlock): string {
  const c = b.content;
  if (typeof c === "string") return c;
  if (!c) return b.props?.caption ?? "";
  if (!Array.isArray(c))
    return c.rows
      .map((row) =>
        row.cells
          .map((cell) =>
            plain({
              type: "paragraph",
              content: Array.isArray(cell) ? cell : cell.content,
            }),
          )
          .join(" "),
      )
      .join(" ");
  return c
    .map((i) =>
      i.type === "text" ? i.text : i.content.map((s) => s.text).join(""),
    )
    .join("");
}

export function normalizeTarget(text: string) {
  return text.normalize("NFKC").trim().toLowerCase();
}
export function references(rows: ContentBlock[]) {
  const links = new Map<string, string>();
  function scan(text: string) {
    for (const match of text.matchAll(
      /(?<![\\\[])\[\[([^\[\]\n|]{1,200})(?:\|[^\[\]\n]{1,200})?\]\](?!\])/gu,
    )) {
      const value = match[1].trim(),
        key = normalizeTarget(value);
      if (key && !links.has(key)) links.set(key, value);
    }
  }
  function inline(content: Inline) {
    scan(
      content
        .map((i) => (i.type === "text" && !i.styles.code ? i.text : "\n"))
        .join(""),
    );
  }
  for (const b of flatten(rows)) {
    if (b.type === "codeBlock") continue;
    const c = b.content;
    if (typeof c === "string") scan(c);
    else if (Array.isArray(c)) inline(c);
    else if (c)
      for (const row of c.rows)
        for (const cell of row.cells)
          inline(Array.isArray(cell) ? cell : cell.content);
  }
  return [...links].map(([key, label]) => ({ key, label }));
}
export function registerKnowledge(db: Database.Database) {
  db.function("ink_key", { deterministic: true }, (title: string) =>
    normalizeTarget(title),
  );
  db.function(
    "ink_document",
    { deterministic: true },
    (json: string, version: number) => {
      const rows =
        version === 1 || version === 2
          ? (blocks.safeParse(JSON.parse(json)).data ?? [])
          : [];
      return JSON.stringify({
        text: flatten(rows).map(plain).join("\n"),
        links: references(rows),
      });
    },
  );
}
