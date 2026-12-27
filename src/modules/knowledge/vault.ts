import { wikiMatches, normalizeTarget } from "./wiki";
import { flatten, type ContentBlock, type Inline } from "../editor/blocks";
export function vaultPath(file: Pick<File, "name" | "webkitRelativePath">) {
  return file.webkitRelativePath
    ? file.webkitRelativePath.split("/").slice(1)
    : [file.name];
}
export function eligible(file: Pick<File, "name" | "webkitRelativePath">) {
  return (
    /\.md$/i.test(file.name) &&
    vaultPath(file).every((p) => p && !p.startsWith("."))
  );
}
export function prepareMarkdown(source: string) {
  return source.replace(
    /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/,
    (_, yaml: string) => {
      const fence = "~".repeat(
        Math.max(
          3,
          ...Array.from(yaml.matchAll(/~+/g), (m) => m[0].length + 1),
        ),
      );
      return fence + "yaml\n" + yaml + "\n" + fence + "\n\n";
    },
  );
}
export function mapWiki(
  rows: ContentBlock[],
  map: (target: string, label: string | undefined, original: string) => string,
) {
  const copy = structuredClone(rows);
  function rewrite(text: string) {
    for (const m of [...wikiMatches(text)].reverse()) {
      if (text[m.index - 1] === "!") continue;
      text =
        text.slice(0, m.index) +
        map(m[1], m[2], m[0]) +
        text.slice(m.index + m[0].length);
    }
    return text;
  }
  function inline(c: Inline) {
    for (const t of c)
      if (t.type === "text" && !t.styles.code) t.text = rewrite(t.text);
  }
  for (const b of flatten(copy)) {
    if (b.type === "codeBlock") continue;
    const c = b.content;
    if (typeof c === "string") b.content = rewrite(c);
    else if (Array.isArray(c)) inline(c);
    else if (c)
      for (const row of c.rows)
        for (const cell of row.cells)
          inline(Array.isArray(cell) ? cell : cell.content);
  }
  return copy;
}
export type Imported = {
  id: string;
  publicId: number;
  path: string;
  title: string;
  contentJson: ContentBlock[];
};
export function vaultResolver(files: Imported[]) {
  const names = new Map<string, Imported | null>();
  for (const f of files) {
    for (const key of new Set([
      normalizeTarget(f.path),
      normalizeTarget(f.title),
    ]))
      names.set(key, names.has(key) ? null : f);
  }
  return (f: Imported) => {
    let changed = false;
    const contentJson = mapWiki(f.contentJson, (target, label, raw) => {
      const name = target.split("#")[0].replace(/\.md$/i, "");
      if (!name) return raw;
      const parts = f.path.split("/").slice(0, -1);
      for (const p of name.split("/")) {
        if (p === "..") parts.pop();
        else if (p !== ".") parts.push(p);
      }
      const hit =
        names.get(normalizeTarget(parts.join("/"))) ??
        names.get(normalizeTarget(name));
      if (!hit) return raw;
      changed = true;
      return "[[#" + hit.publicId + "|" + (label || hit.title) + "]]";
    });
    return changed ? contentJson : null;
  };
}
