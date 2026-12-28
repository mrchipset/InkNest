import type { ContentBlock, Inline } from "../editor/blocks";
import { plain } from "../knowledge/text";
import { info } from "../reading/code";
import { wikiMatches, normalizeTarget } from "../knowledge/wiki";

const escape = (s: string) =>
  s
    .replace(/[\\*_[\]`~<>]/g, "\\$&")
    .replace(/^(\s*)(#{1,6}|[-+])(?=\s)/gm, "$1\\$2");
export const label = (s: string) => escape(s.replace(/\s+/g, " ").trim());
function ticks(s: string, min: number) {
  let n = min;
  for (const run of s.matchAll(/`+/g)) n = Math.max(n, run[0].length + 1);
  return "`".repeat(n);
}
export function markdownBody(
  rows: ContentBlock[],
  canonical: string,
  images: Set<string>,
  targets: Map<string, string>,
) {
  const origin = new URL(canonical).origin;
  function link(text: string, href: string) {
    let url: URL;
    try {
      url = new URL(href, canonical);
    } catch {
      return text;
    }
    if (url.origin === origin) {
      let path;
      try {
        path = decodeURIComponent(url.pathname);
      } catch {
        return text;
      }
      if (/^\/(admin|api)(\/|$)/i.test(path) && !images.has(path)) return text;
    }
    return (
      "[" +
      text +
      "](" +
      url.href.replaceAll("(", "%28").replaceAll(")", "%29") +
      ")"
    );
  }
  function wiki(value: string) {
    let out = "",
      offset = 0;
    for (const m of wikiMatches(value)) {
      const title = escape(m[2]?.trim() || m[1].trim()),
        href = targets.get(normalizeTarget(m[1]));
      out +=
        escape(value.slice(offset, m.index)) +
        (href ? link(title, href) : title);
      offset = m.index + m[0].length;
    }
    return out + escape(value.slice(offset));
  }
  function rich(items: Inline, allowWiki = true): string {
    return items
      .map((item) => {
        if (item.type === "link")
          return link(rich(item.content, false), item.href);
        const { text, styles: s } = item;
        let value = allowWiki ? wiki(text) : escape(text);
        if (s.code) {
          const fence = ticks(text, 1),
            pad = /^`|`$|^ .* $/.test(text) ? " " : "";
          value = fence + pad + text + pad + fence;
        }
        if (s.bold) value = "**" + value + "**";
        if (s.italic) value = "*" + value + "*";
        if (s.strike) value = "~~" + value + "~~";
        return value;
      })
      .join("");
  }
  function block(b: ContentBlock) {
    const { props: p, content: c } = b;
    if (b.type === "codeBlock") {
      const source = plain(b),
        fence = ticks(source, 3);
      return (
        fence +
        (p?.language ? info(p.language).fence : "") +
        "\n" +
        source +
        "\n" +
        fence
      );
    }
    if (b.type === "image")
      return p?.url && images.has(p.url)
        ? "!" + link(label(p.caption || ""), p.url)
        : "";
    if (b.type === "divider") return "---";
    if (c && typeof c === "object" && !Array.isArray(c)) {
      const cells = c.rows.map((row) =>
        row.cells.map((cell) =>
          rich(Array.isArray(cell) ? cell : cell.content)
            .replaceAll("|", "\\|")
            .replace(/\r?\n/g, "<br>"),
        ),
      );
      const width = Math.max(...cells.map((r) => r.length));
      if (!width) return "";
      if (!c.headerRows) cells.unshift(Array(width).fill(""));
      cells.splice(1, 0, Array(width).fill("---"));
      return cells
        .map(
          (r) =>
            "| " +
            r.concat(Array(width - r.length).fill("")).join(" | ") +
            " |",
        )
        .join("\n");
    }
    const value = typeof c === "string" ? wiki(c) : rich(c ?? []);
    switch (b.type) {
      case "heading":
        return "#".repeat(p?.level ?? 2) + " " + value;
      case "quote":
        return value
          .replace(/^\\\[!([a-z]+)\\\]/i, "[!$1]")
          .replace(/^/gm, "> ");
      default:
        return value;
    }
  }
  function render(list: ContentBlock[]): string {
    let number = 0;
    return list
      .map((b) => {
        number =
          b.type === "numberedListItem" ? (b.props?.start ?? number + 1) : 0;
        const prefix =
          b.type === "numberedListItem"
            ? number + ". "
            : b.type.endsWith("ListItem")
              ? "- "
              : "";
        const check =
          b.type === "checkListItem"
            ? b.props?.checked
              ? "[x] "
              : "[ ] "
            : "";
        let body = check + block(b);
        if (b.children?.length) body += "\n\n" + render(b.children);
        return prefix + body.replaceAll("\n", "\n" + " ".repeat(prefix.length));
      })
      .join("\n\n");
  }
  return render(rows);
}
