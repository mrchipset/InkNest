import { common, createLowlight } from "lowlight";
const highlighter = createLowlight(common);
export const languages = highlighter.listLanguages().sort();
type Token = { from: number; to: number; className: string };
export function highlight(text: string, lang: string): Token[] {
  if (!lang || !highlighter.registered(lang) || text.length > 30000) return [];
  const result: Token[] = [];
  let offset = 0;
  const root = highlighter.highlight(lang, text);
  function visit(nodes: typeof root.children, cls = "") {
    for (const child of nodes) {
      if (child.type === "element")
        visit(
          child.children,
          Array.isArray(child.properties.className)
            ? child.properties.className.join(" ")
            : cls,
        );
      if (child.type === "text") {
        const from = offset;
        offset += child.value.length;
        if (offset > from) result.push({ from, to: offset, className: cls });
      }
    }
  }
  visit(root.children);
  return result;
}
