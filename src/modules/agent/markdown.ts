import { unified } from "unified";
import parse from "remark-parse";
import gfm from "remark-gfm";
import type { Nodes } from "mdast";
import { convert } from "../migration/convert";
import { imageId, flatten } from "../editor/blocks";
import { preserveCalloutLines } from "../editor/callouts";
import { Failure } from "@/core/http";
import type { Agent } from "./identity";
import { ownsImage } from "./images";
const parser = unified().use(parse).use(gfm);
const invalid = () =>
  new Failure(
    422,
    "INVALID_MARKDOWN",
    "请检查 Markdown、链接和图片，仅支持本 Agent 上传的图片，不接受 HTML",
  );
export function toBlocks(agent: Agent, markdown: string) {
  try {
    function inspect(node: Nodes, depth = 0) {
      if (depth > 32 || node.type === "html") throw invalid();
      if ("children" in node)
        for (const child of node.children) inspect(child, depth + 1);
    }
    inspect(parser.parse(markdown));
    const rows = convert(
      "<!--markdown-->" + preserveCalloutLines(markdown),
      (url) => {
        if (imageId(url)) return url;
        if (!/^(https?:\/\/|mailto:|#|\/archives\/)/i.test(url))
          throw invalid();
        return url;
      },
      () => {
        throw invalid();
      },
    );
    if (!rows.length) throw invalid();
    for (const block of flatten(rows)) {
      if (
        block.type === "image" &&
        !ownsImage(agent, imageId(block.props?.url)!)
      )
        throw invalid();
    }
    return rows;
  } catch {
    throw invalid();
  }
}
