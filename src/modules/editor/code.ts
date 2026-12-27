import { common, createLowlight } from "lowlight";
import { diagrams, renderDiagram } from "./diagram";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Decoration, type EditorView } from "@tiptap/pm/view";
const highlighter = createLowlight(common);
type Token = { from: number; to: number; className: string };
const cache = new WeakMap<PMNode, Token[]>();
function tokens(node: PMNode) {
  const text = node.textContent,
    lang = node.attrs.language;
  if (!lang || !highlighter.registered(lang) || text.length > 30000) return [];
  const saved = cache.get(node);
  if (saved) return saved;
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
        if (cls && offset > from)
          result.push({ from, to: offset, className: cls });
      }
    }
  }
  visit(root.children);
  cache.set(node, result);
  return result;
}
function controls(
  view: EditorView,
  getPos: () => number | undefined,
  language: string,
) {
  const bar = document.createElement("span");
  bar.className = "code-controls";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "代码语言");
  for (const lang of new Set([
    "text",
    ...diagrams.map((d) => d.language),
    ...highlighter.listLanguages().sort(),
    language,
  ]))
    select.add(new Option(lang === "text" ? "纯文本" : lang, lang));
  select.value = language;
  select.onchange = () => {
    const pos = getPos();
    if (pos == null || !view.editable) return;
    view.dispatch(
      view.state.tr.setNodeAttribute(pos - 1, "language", select.value),
    );
    view.focus();
  };
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = "复制代码";
  btn.onclick = async () => {
    const pos = getPos();
    if (pos == null) return;
    try {
      await navigator.clipboard.writeText(
        view.state.doc.resolve(pos).parent.textContent,
      );
      btn.textContent = "已复制";
    } catch {
      btn.textContent = "请手动复制";
    }
    setTimeout(() => {
      btn.textContent = "复制代码";
    }, 1800);
  };
  bar.append(select, btn);
  return bar;
}
export function codeDecorations(node: PMNode, pos: number) {
  const language = node.attrs.language || "text";
  let cancel: (() => void) | undefined;
  return [
    ...(diagrams.some((d) => d.language === language)
      ? [
          Decoration.widget(
            pos + node.nodeSize - 1,
            () => {
              const el = document.createElement("span");
              el.className = "diagram";
              cancel = renderDiagram(el, language, node.textContent);
              return el;
            },
            {
              key: "preview:" + language + ":" + node.textContent,
              side: 3,
              ignoreSelection: true,
              destroy: () => cancel?.(),
            },
          ),
        ]
      : []),
    Decoration.widget(
      pos + 1,
      (view, getPos) => controls(view, getPos, language),
      {
        key: "code:" + language,
        side: -5,
        stopEvent: () => true,
        ignoreSelection: true,
      },
    ),
    ...tokens(node).map((t) =>
      Decoration.inline(pos + 1 + t.from, pos + 1 + t.to, {
        class: t.className,
      }),
    ),
  ];
}
