import { convert } from "../migration/convert";
import { Failure } from "@/core/http";
import type { Agent } from "./identity";
export function toBlocks(_agent: Agent, markdown: string) {
  try {
    const rows = convert(
      "<!--markdown-->" + markdown,
      (url) => url,
      () => {
        throw new Failure(422, "INVALID_MARKDOWN", "请检查图片和 HTML 内容");
      },
    );
    if (
      rows.some((b) => b.type === "image") ||
      markdown.includes("/api/v1/media/")
    )
      throw Error();
    return rows;
  } catch {
    throw new Failure(
      422,
      "INVALID_MARKDOWN",
      "请检查 Markdown 格式、图片与链接",
    );
  }
}
