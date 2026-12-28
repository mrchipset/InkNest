import { highlight, languages } from "./highlight";
import { info } from "../reading/code";
import { diagrams, renderDiagram } from "./diagram";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Decoration, type EditorView } from "@tiptap/pm/view";
const cache = new WeakMap<PMNode, ReturnType<typeof highlight>>();
function tokens(node: PMNode) {
  const saved = cache.get(node);
  if (saved) return saved;
  const result = highlight(
    node.textContent,
    info(node.attrs.language).language,
  ).filter((t) => t.className);
  cache.set(node, result);
  return result;
}
function controls(
  view: EditorView,
  getPos: () => number | undefined,
  language: string,
) {
  const bar = document.createElement("span");
  const meta = info(language);
  bar.className = "code-controls";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "代码语言");
  for (const lang of new Set([
    "text",
    ...diagrams.map((d) => d.language),
    ...languages,
    meta.language,
  ]))
    select.add(new Option(lang === "text" ? "纯文本" : lang, lang));
  select.value = meta.language;
  const options = document.createElement("button");
  options.type = "button";
  options.textContent = meta.file || "设置";
  options.setAttribute("aria-label", "代码块设置");
  const save = (value: string) => {
    const pos = getPos();
    if (pos == null || !view.editable) return;
    if (value.length > 80 || info(value).fence !== value) {
      alert("请检查代码设置格式，总长度不超过 80 个字符");
      return;
    }
    view.dispatch(view.state.tr.setNodeAttribute(pos - 1, "language", value));
    view.focus();
  };
  select.onchange = () =>
    save(select.value + meta.fence.slice(meta.language.length));
  options.onclick = () => {
    const value = prompt(
      "文件名、高亮行、分组（均可选）\n示例：file=main.c {2,4-6} group=demo",
      meta.fence.slice(meta.language.length).trim(),
    );
    if (value !== null)
      save((meta.language + " " + value).trim().replace(/\s+/g, " "));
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
  bar.append(select, options, btn);
  return bar;
}
export function codeDecorations(node: PMNode, pos: number) {
  const raw = node.attrs.language || "text";
  const { language } = info(raw);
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
    Decoration.widget(pos + 1, (view, getPos) => controls(view, getPos, raw), {
      key: "code:" + raw,
      side: -5,
      stopEvent: () => true,
      ignoreSelection: true,
    }),
    ...tokens(node).map((t) =>
      Decoration.inline(pos + 1 + t.from, pos + 1 + t.to, {
        class: t.className,
      }),
    ),
  ];
}
