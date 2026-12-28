import { it, expect } from "vitest";
import { info, tokensByLine } from "@/modules/reading/code";
it("retains highlight runs across newlines and validates fence options", () => {
  expect(tokensByLine("ab\ncd", [{ from: 0, to: 5, className: "kw" }])).toEqual(
    [[{ text: "ab", className: "kw" }], [{ text: "cd", className: "kw" }]],
  );
  expect(info("ts file=app.ts {1,4-8} group=sample")).toMatchObject({
    file: "app.ts",
    lines: [[1], [4, 8]],
    group: "sample",
  });
  expect(info("js file=<script>").fence).toBe("js");
});
import { headings, bookmark, progress } from "@/modules/reading/anchors";
it("keeps Unicode heading links stable and ignores finished positions", () => {
  const h = { type: "heading" as const, content: "设备 配置" };
  const result = headings([{ type: "heading", content: "Intro" }, h, { ...h }]);
  expect(result.ids.get(h)).toBe("h-设备-配置");
  expect(result.items[2].id).toBe("h-设备-配置-2");
  expect(progress(-500, 1600, 600)).toBe(0.5);
  expect(bookmark("bad")).toBeNull();
  expect(
    bookmark(JSON.stringify({ fraction: 1, anchor: "", offset: 0 })),
  ).toBeNull();
});
import { preferences, defaults } from "@/modules/reading/preferences";
it("only accepts known reading preferences", () => {
  expect(preferences(null)).toEqual(defaults);
  expect(preferences({ width: "宽屏", font: "test", size: "0" })).toEqual({
    ...defaults,
    width: "宽屏",
  });
});
