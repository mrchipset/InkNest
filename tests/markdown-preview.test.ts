import { it, expect } from "vitest";
import { Schema } from "@tiptap/pm/model";
import {
  backticks,
  inlineTokens,
  tableSource,
  imageSource,
} from "@/modules/editor/markdown";
const schema = new Schema({
  nodes: {
    doc: { content: "block*" },
    paragraph: { group: "block", content: "text*" },
    text: {},
    table: { group: "block", content: "row+" },
    row: { content: "cell+" },
    cell: { content: "paragraph+" },
    image: { group: "block", attrs: { url: {}, caption: {} } },
  },
  marks: { code: {}, bold: {}, link: { attrs: { href: {} } } },
});

it("extends fences past embedded backticks and pads inline code", () => {
  expect(backticks("hello ``` world", 3)).toBe("````");
  const node = schema.node("paragraph", null, [
    schema.text("`x`", [schema.mark("code")]),
  ]);
  const { tokens } = inlineTokens(node, { from: 1, to: 1 });
  expect(tokens.get(0)?.open).toBe("`` ");
  expect(tokens.get(3)?.close).toBe(" ``");
});
it("escapes pipes in table cells and reflects a changed row", () => {
  const row = (v: string) =>
    schema.node("row", null, [
      schema.node("cell", null, [
        schema.node("paragraph", null, [schema.text(v, [schema.mark("bold")])]),
      ]),
    ]);
  const table = schema.node("table", null, [row("A|B"), row("C")]);
  expect(tableSource(table)).toBe("| **A\\|B** |\n| --- |\n| **C** |");
  const updated = table.copy(table.content.replaceChild(1, row("D")));
  expect(tableSource(updated)).toContain("| **D** |");
});
it("keeps adjacent links distinct and brackets URLs containing parentheses", () => {
  const link = (name: string) =>
    schema.text(name, [
      schema.mark("link", { href: "https://example.org/(" + name + ")" }),
    ]);
  const line = schema.node("paragraph", null, [link("A"), link("B")]);
  const { tokens } = inlineTokens(line, { from: 1, to: 1 });
  expect(tokens.get(0)).toBeUndefined();
  expect(tokens.get(1)?.open).toBe("[");
  expect(tokens.get(2)?.close).toBe("](<https://example.org/(B)>)");
  expect(
    imageSource(schema.node("image", { url: "/photo", caption: "[test]" })),
  ).toBe("![\\[test\\]](/photo)");
});
