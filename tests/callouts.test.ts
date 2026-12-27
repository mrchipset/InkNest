import { it, expect } from "vitest";
import {
  callout,
  splitCallout,
  preserveCalloutLines,
} from "@/modules/editor/callouts";

it("recognizes aliases, defaults and plain quotes", () => {
  expect(callout("[!ERROR]")?.label).toBe("危险");
  expect(splitCallout("[!tip]\n正文")?.title).toEqual([]);
  expect(splitCallout("[!unknown] example")).toBeUndefined();
  expect(splitCallout("ordinary [!danger]")).toBeUndefined();
});

it("keeps emphasis and linked text on the correct side of the title break", () => {
  const text = (text: string) => ({
    type: "text" as const,
    text,
    styles: { bold: true },
  });
  const link = {
    type: "link" as const,
    href: "/more",
    content: [text("原文")],
  };
  const box = splitCallout([
    text("[!warning] 操作前\n阅读"),
    link,
    text("\n再试"),
  ]);
  expect(box?.title).toEqual([text("操作前")]);
  expect(box?.body).toEqual([text("阅读"), link, text("\n再试")]);
});

it("only preserves line breaks in callouts outside fenced code", () => {
  const sample = "> [!tip] 标题\n> 正文\n> 结束";
  const other = "\n\n> 普通\n> 引用\n\n~~~md\n" + sample + "\n~~~";
  expect(preserveCalloutLines(sample + other)).toBe(
    "> [!tip] 标题  \n> 正文  \n> 结束" + other,
  );
});
it("separates the initial fold state from the heading", () => {
  for (const fold of ["+", "-"]) {
    const box = splitCallout("[!tip]" + fold + " 标题\n正文");
    expect(box?.fold).toBe(fold);
    expect(box?.title).toEqual([{ type: "text", text: "标题", styles: {} }]);
  }
});
