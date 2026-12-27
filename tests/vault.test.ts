import { it, expect } from "vitest";
import {
  eligible,
  prepareMarkdown,
  vaultResolver,
  type Imported,
} from "@/modules/knowledge/vault";
it("excludes hidden files, preserves metadata and resolves relative vault paths outside code", () => {
  expect(
    eligible({ name: "a.md", webkitRelativePath: "Vault/.obsidian/a.md" }),
  ).toBe(false);
  expect(prepareMarkdown("---\ntags: hi\n---\nbody")).toContain("~~~yaml");
  const a: Imported = {
    title: "A",
    path: "Books/A",
    id: "a",
    publicId: 5,
    contentJson: [
      { type: "paragraph", content: "[[../Docs/B.md#test|Alias]] [[B]]" },
      { type: "codeBlock", content: "[[B]]" },
    ],
  };
  const b = { ...a, title: "B", path: "Docs/B", publicId: 6 };
  const result = vaultResolver([a, b])(a)!;
  expect(result[0].content).toBe("[[#6|Alias]] [[#6|B]]");
  expect(result[1].content).toBe("[[B]]");
});
