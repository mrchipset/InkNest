import { unified } from "unified";
import { restoreFences } from "../reading/fences";
import parse from "remark-parse";
import gfm from "remark-gfm";
import html from "remark-rehype";
import stringify from "rehype-stringify";
import { fromHtml } from "hast-util-from-html";
import type { Element, RootContent } from "hast";
import {
  blocks,
  imageId,
  type ContentBlock,
  type Inline,
} from "../editor/blocks";

const markdown = unified()
  .use(parse)
  .use(gfm)
  .use(html, { allowDangerousHtml: true })
  .use(stringify, { allowDangerousHtml: true });
const ignored = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "template",
  "noscript",
]);
type Styles = Extract<Inline[number], { type: "text" }>["styles"];
const marks: Record<string, Styles> = {
  strong: { bold: true },
  b: { bold: true },
  em: { italic: true },
  i: { italic: true },
  del: { strike: true },
  s: { strike: true },
  u: { underline: true },
  code: { code: true },
};
const text = (text: string, styles: Styles = {}) => ({
  type: "text" as const,
  text,
  styles,
});
function plain(node: RootContent): string {
  if (node.type === "text") return node.value;
  if (node.type !== "element" || ignored.has(node.tagName)) return "";
  return node.tagName === "br" ? "\n" : node.children.map(plain).join("");
}
export function convert(
  body: string,
  resolve: (url: string) => string | undefined,
  warn: (reason: string) => void,
) {
  // Parse into an inert tree. Only the explicit BlockNote types below can reach the renderer.
  // A raw HTML card without a trailing blank line can absorb the next image.
  const input = body
    .replace(/^\uFEFF/, "")
    .replace(
      /^!!!\s*<center>\s*\[card\]([\w.-]+\/[\w.-]+)\[\/card\]\s*<\/center>\s*!!![ \t]*\r?$/gm,
      "\n[$1](https://github.com/$1)\n",
    );
  const markup = /^\s*<!--markdown-->/.test(input)
    ? String(markdown.processSync(input.replace(/^\s*<!--markdown-->/, "")))
    : input;
  const root = fromHtml(markup, { fragment: true });
  const output: ContentBlock[] = [];
  function group(
    nodes: RootContent[],
    type: ContentBlock["type"] = "paragraph",
    props: ContentBlock["props"] = {},
    depth = 0,
  ) {
    if (depth > 12) throw Error("Too many nested blocks");
    const out: ContentBlock[] = [];
    let line: Inline = [];
    function flush() {
      if (line.length && line.some((t) => t.type === "link" || t.text.trim()))
        out.push({ type, props, content: line });
      line = [];
    }
    function walk(node: RootContent, styles: Styles = {}, href?: string) {
      function append(value: string) {
        if (!value) return;
        const run = text(value, styles);
        line.push(href ? { type: "link", href, content: [run] } : run);
      }
      if (node.type === "text") {
        append(node.value);
        return;
      }
      if (node.type !== "element") return;
      const { tagName: tag, properties: p, children } = node;
      if (ignored.has(tag)) {
        warn("Removed unsafe <" + tag + ">");
        return;
      }
      if (tag === "br") {
        append("\n");
        return;
      }
      if (tag === "img") {
        const raw = String(p.src ?? ""),
          url = resolve(raw),
          caption = String(p.alt ?? "").slice(0, 2048);
        if (url && imageId(url)) {
          flush();
          out.push({
            type: "image",
            props: {
              url,
              caption,
              name: caption.slice(0, 255),
              showPreview: true,
            },
          });
        } else {
          warn("Image retained as text or link");
          const run = text(caption || raw || "Image");
          line.push(url ? { type: "link", href: url, content: [run] } : run);
        }
        return;
      }
      if (tag === "a") href = resolve(String(p.href ?? ""));
      if (tag === "pre") {
        flush();
        const child = children.find(
          (n): n is Element => n.type === "element" && n.tagName === "code",
        );
        const lang =
          String(child?.properties.className ?? "").match(
            /language-([\w#+.-]+)/,
          )?.[1] ?? "text";
        out.push({
          type: "codeBlock",
          props: { language: lang },
          content: [text(plain(node).replace(/\n$/, ""))],
        });
        return;
      }
      if (tag === "hr") {
        flush();
        out.push({ type: "divider" });
        return;
      }
      if (tag === "table") {
        flush();
        const rows: { cells: Inline[] }[] = [];
        function collect(el: Element) {
          if (el.tagName === "tr") {
            const cells = el.children
              .filter(
                (c): c is Element =>
                  c.type === "element" && ["td", "th"].includes(c.tagName),
              )
              .map((c) => [text(plain(c))]);
            if (cells.length) rows.push({ cells });
          } else
            for (const n of el.children) if (n.type === "element") collect(n);
        }
        collect(node);
        const width = Math.max(0, ...rows.map((r) => r.cells.length));
        for (const r of rows) while (r.cells.length < width) r.cells.push([]);
        if (width)
          out.push({
            type: "table",
            content: {
              type: "tableContent",
              columnWidths: Array(width).fill(null),
              headerRows: 1,
              rows,
            },
          });
        return;
      }
      if (tag === "ol" || tag === "ul") {
        flush();
        for (const child of children) {
          if (child.type !== "element" || child.tagName !== "li") continue;
          const checkbox = child.children.find(
            (n): n is Element => n.type === "element" && n.tagName === "input",
          );
          const [first, ...rest] = group(
            child.children,
            checkbox
              ? "checkListItem"
              : tag === "ol"
                ? "numberedListItem"
                : "bulletListItem",
            checkbox ? { checked: !!checkbox.properties.checked } : {},
            depth + 1,
          );
          if (first)
            out.push({
              ...first,
              children: [...(first.children ?? []), ...rest],
            });
        }
        return;
      }
      if (/^h[1-6]$/.test(tag) || tag === "blockquote") {
        flush();
        out.push(
          ...group(
            children,
            tag === "blockquote" ? "quote" : "heading",
            tag === "blockquote" ? {} : { level: Number(tag[1]) },
            depth + 1,
          ),
        );
        return;
      }
      const block = [
        "p",
        "div",
        "section",
        "article",
        "summary",
        "details",
        "center",
        "figure",
        "figcaption",
      ].includes(tag);
      if (block) flush();
      const nested = { ...styles, ...marks[tag] };
      for (const c of children) walk(c, nested, href);
      if (block) flush();
    }
    for (const node of nodes) walk(node);
    flush();
    return out;
  }
  output.push(...group(root.children));
  if (/^\s*<!--markdown-->/.test(input))
    restoreFences(input.replace(/^\s*<!--markdown-->/, ""), output);
  return blocks.parse(output);
}
