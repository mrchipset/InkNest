import { expect, it } from "vitest";
import { markdownBody } from "@/modules/content/markdown";
import { exportFences, restoreFences } from "@/modules/reading/fences";
it("round trips filename, emphasized lines and tabs without leaking fence markup into code", () => {
  const fence = "```ts file=demo.ts {2} group=example\nhello\n```";
  const rows: ContentBlock[] = [{ type: "codeBlock", content: "hello" }];
  restoreFences(fence, rows);
  expect(exportFences("```ts\nhello\n```", rows)).toEqual(fence);
  expect(
    markdownBody(rows, "https://example.org", new Set(), new Map()),
  ).toEqual(fence);
});
import type { ContentBlock } from "@/modules/editor/blocks";
const text = (value: string) => [
  { type: "text" as const, text: value, styles: {} },
];
const render = (rows: ContentBlock[]) =>
  markdownBody(
    rows,
    "https://example.org/post",
    new Set(["/api/v1/media/ok/file"]),
    new Map([["about", "/about"]]),
  );
it("preserves code, nested lists, callouts and tables in public Markdown", () => {
  const md = render([
    { type: "heading", content: "标题" },
    { type: "quote", content: "[!danger] 注意\n不要执行" },
    {
      type: "numberedListItem",
      content: "one",
      children: [
        { type: "checkListItem", props: { checked: true }, content: "child" },
      ],
    },
    {
      type: "codeBlock",
      props: { language: "ts" },
      content: "```\n[[literal]]",
    },
    {
      type: "table",
      content: {
        type: "tableContent",
        columnWidths: [null],
        headerRows: 1,
        rows: [{ cells: [text("a|b")] }, { cells: [text("c")] }],
      },
    },
  ]);
  for (const s of [
    "## 标题",
    "> [!danger] 注意\n> 不要执行",
    "1. one\n   \n   - [x] child",
    "````ts\n```\n[[literal]]\n````",
    "| a\\|b |\n| --- |\n| c |",
  ])
    expect(md).toContain(s);
});
it("resolves only public wiki targets and authorized local media", () => {
  const md = render([
    { type: "paragraph", content: "[[About|详情]] [[Hidden|别名]]" },
    { type: "image", props: { caption: "图", url: "/api/v1/media/ok/file" } },
    {
      type: "image",
      props: { caption: "private", url: "/api/v1/media/private/file" },
    },
    {
      type: "paragraph",
      content: [
        {
          type: "link",
          href: "/api/v1/media/private/file",
          content: text("file"),
        },
        { type: "link", href: "/docs", content: text("Docs") },
      ],
    },
  ]);
  expect(md).toContain("[详情](https://example.org/about) 别名");
  expect(md).toContain("![图](https://example.org/api/v1/media/ok/file)");
  expect(md).toContain("[Docs](https://example.org/docs)");
  expect(md).not.toMatch(/Hidden|private/);
});
