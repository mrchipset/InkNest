import type { Mark, Node as PMNode } from "@tiptap/pm/model";

export function backticks(text: string, minimum = 1) {
  let size = minimum;
  for (const match of text.matchAll(/`+/g))
    size = Math.max(size, match[0].length + 1);
  return "`".repeat(size);
}

function destination(url: string) {
  return /[\s()<>]/.test(url)
    ? "<" + url.replaceAll("<", "%3C").replaceAll(">", "%3E") + ">"
    : url;
}

export function imageSource(node: PMNode) {
  const alt = String(node.attrs.caption || node.attrs.name || "").replace(
    /[\\[\]]/g,
    "\\$&",
  );
  return "![" + alt + "](" + destination(node.attrs.url) + ")";
}

type Span = { mark: Mark; from: number; to: number };
const pairs: Record<string, [string, string]> = {
  bold: ["**", "**"],
  italic: ["*", "*"],
  strike: ["~~", "~~"],
  underline: ["<u>", "</u>"],
};
function delimiters(
  { mark, from, to }: Span,
  parent: PMNode,
): [string, string] {
  const name = mark.type.name;
  if (name === "link") return ["[", "](" + destination(mark.attrs.href) + ")"];
  if (name === "code") {
    const text = parent.textBetween(from, to);
    const fence = backticks(text);
    const padding = /^`|`$|^ .+ $/.test(text) ? " " : "";
    return [fence + padding, padding + fence];
  }
  if (name === "textColor" || name === "backgroundColor") {
    const property = name === "textColor" ? "color" : "background-color";
    return [
      '<span style="' + property + ": " + mark.attrs.stringValue + '">',
      "</span>",
    ];
  }
  return pairs[name];
}
const order = [
  "link",
  "textColor",
  "backgroundColor",
  "underline",
  "strike",
  "bold",
  "italic",
  "code",
];

// Keep a mark open across adjacent text nodes with different inner styles.
// Close and reopen crossing ranges so the displayed delimiters stay balanced.
function spans(parent: PMNode) {
  const spans: Span[] = [];
  const open: Span[] = [];
  parent.forEach((node, pos) => {
    const marks = node.isText
      ? node.marks.filter((m) => order.includes(m.type.name))
      : [];
    let shared = 0;
    while (shared < open.length && open[shared].mark.isInSet(marks)) shared++;
    open.length = shared;
    const starts = marks.filter((m) => !open.some((s) => s.mark.eq(m)));
    starts.sort(
      (a, b) => order.indexOf(a.type.name) - order.indexOf(b.type.name),
    );
    for (const mark of starts) {
      const span = { mark, from: pos, to: pos };
      open.push(span);
      spans.push(span);
    }
    for (const span of open) span.to = pos + node.nodeSize;
  });
  return spans;
}

export function inlineTokens(
  parent: PMNode,
  selection?: { from: number; to: number },
) {
  const tokens = new Map<number, { open: string; close: string }>();
  function at(pos: number) {
    let t = tokens.get(pos);
    if (!t) {
      t = { open: "", close: "" };
      tokens.set(pos, t);
    }
    return t;
  }
  const ranges = spans(parent);
  const active = ranges.filter(
    (r) => !selection || (r.from <= selection.from && r.to >= selection.to),
  );
  // When the caret is at a boundary, prefer the run to its right.
  const focus =
    selection && active.some((r) => r.from === selection.from)
      ? active.filter((r) => r.to !== selection.from)
      : active;
  for (const r of focus) {
    const [open, close] = delimiters(r, parent);
    at(r.from).open += open;
    at(r.to).close = close + at(r.to).close;
  }
  return { tokens, focus };
}

function cellSource(parent: PMNode) {
  const { tokens } = inlineTokens(parent);
  let text = "";
  parent.forEach((node, pos) => {
    const marker = tokens.get(pos);
    if (marker) text += marker.close + marker.open;
    text += node.isText ? node.text : "<br>";
  });
  return (text + (tokens.get(parent.content.size)?.close ?? ""))
    .replaceAll("|", "\\|")
    .replaceAll("\n", "<br>");
}

const tables = new WeakMap<PMNode, string>();
export function tableSource(table: PMNode) {
  const cached = tables.get(table);
  if (cached) return cached;
  const rows: string[][] = [];
  table.forEach((row) => {
    const cells: string[] = [];
    row.forEach((cell) => {
      const lines: string[] = [];
      cell.forEach((line) => lines.push(cellSource(line)));
      cells.push(lines.join("<br>"));
      for (let n = 1; n < cell.attrs.colspan; n++) cells.push("");
    });
    rows.push(cells);
  });
  const width = rows.reduce((n, row) => Math.max(n, row.length), 0);
  rows.splice(1, 0, Array(width).fill("---"));
  const source = rows
    .map(
      (row) =>
        "| " +
        Array.from({ length: width }, (_, i) => row[i] ?? "").join(" | ") +
        " |",
    )
    .join("\n");
  tables.set(table, source);
  return source;
}
