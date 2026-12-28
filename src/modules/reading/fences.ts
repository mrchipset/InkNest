import { unified } from "unified";
import parse from "remark-parse";
import type { Nodes, Code } from "mdast";
import { info } from "./code";

type Row = { type: string; props?: object; children?: Row[] };
function pairs(text: string, rows: Row[]) {
  const blocks: Row[] = [],
    nodes: Code[] = [];
  function walk(row: Row) {
    if (row.type === "codeBlock") blocks.push(row);
    row.children?.forEach(walk);
  }
  rows.forEach(walk);
  if (!blocks.length) return [];
  function visit(node: Nodes) {
    if (node.type === "code") nodes.push(node);
    if ("children" in node) node.children.forEach(visit);
  }
  visit(unified().use(parse).parse(text));
  if (nodes.length !== blocks.length) return [];
  return nodes.map((node, i) => ({ node, block: blocks[i] }));
}
// BlockNote stores the complete fence info string in its existing language attribute.
export function restoreFences<T extends Row[]>(text: string, rows: T) {
  for (const { node, block } of pairs(text, rows)) {
    if (!node.meta || !node.lang) continue;
    const meta = info(node.lang + " " + node.meta);
    if (meta.fence !== meta.language && meta.fence.length <= 80)
      block.props = { ...block.props, language: meta.fence };
  }
  return rows;
}
export function exportFences(text: string, rows: Row[]) {
  for (const { block, node } of pairs(text, rows).reverse()) {
    const meta = info((block.props as { language?: string })?.language);
    const start = node.position?.start.offset;
    if (start === undefined || meta.fence === meta.language) continue;
    const line = text.slice(start).match(/^([`~]{3,})[^\r\n]*/);
    if (line)
      text =
        text.slice(0, start) +
        line[1] +
        meta.fence +
        text.slice(start + line[0].length);
  }
  return text;
}
