import { expect, it } from "vitest";
import { convert } from "@/modules/migration/convert";
it("imports references, lists and literal code without executable HTML", () => {
  const url = "/api/v1/media/" + crypto.randomUUID() + "/file";
  const blocks = convert(
    "<!--markdown-->\n## 标题\n\n![图][1]\n\n[1]: /photo\n\n- **A**\n  - B\n\n```js\n<script>x</script>\n```",
    () => url,
    () => {},
  );
  expect(blocks.map((b) => b.type)).toEqual([
    "heading",
    "image",
    "bulletListItem",
    "codeBlock",
  ]);
  expect(blocks[1].props?.url).toBe(url);
  expect(blocks[2].children).toHaveLength(1);
  expect(blocks[3].content).toMatchObject([{ text: "<script>x</script>" }]);
  expect(
    JSON.stringify(
      convert(
        "<p>ok<script>bad</script></p>",
        () => undefined,
        () => {},
      ),
    ),
  ).not.toContain("bad");
});
it("keeps the reference image following a legacy project card", () => {
  const source =
    "<!--markdown-->\n!!!\n<center>\n[card]org/project[/card]\n</center>\n!!!\n![example][1]\n\n[1]: /image";
  const image = "/api/v1/media/" + crypto.randomUUID() + "/file";
  const result = convert(
    source,
    (url) => (url === "/image" ? image : url),
    () => {},
  );
  expect(result[1].props?.url).toBe(image);
  expect(result[0].content).toMatchObject([
    { href: "https://github.com/org/project" },
  ]);
});
