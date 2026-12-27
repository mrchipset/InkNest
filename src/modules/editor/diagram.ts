export const diagrams = [
  {
    language: "mermaid",
    title: "流程图",
    aliases: ["flowchart", "图表"],
    example: "flowchart LR\n  A[开始] --> B[完成]",
  },
  {
    language: "math",
    title: "数学公式",
    aliases: ["katex", "latex"],
    example: "E = mc^2",
  },
];
export function renderDiagram(
  element: HTMLElement,
  language: string,
  source: string,
) {
  let cancelled = false;
  const timer = setTimeout(async () => {
    try {
      if (source.length > 8000) throw Error("内容过长");
      if (language === "mermaid") {
        const { renderMermaidSVG } = await import("beautiful-mermaid");
        if (cancelled) return;
        if (source.split("\n").length > 200) throw Error("流程图过大");
        const svg = renderMermaidSVG(source, {
          bg: "#ffffff",
          fg: "#18342f",
          font: "sans-serif",
        });
        // Keep diagram markup isolated from the article DOM.
        const image = document.createElement("img");
        image.alt = "Mermaid 流程图";
        image.onerror = () => {
          if (!cancelled) element.textContent = source;
        };
        image.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        element.replaceChildren(image);
      } else if (language === "math") {
        const { default: katex } = await import("katex");
        if (cancelled) return;
        katex.render(source, element, {
          displayMode: true,
          trust: false,
          maxExpand: 250,
          maxSize: 20,
          throwOnError: true,
        });
      }
    } catch {
      if (!cancelled)
        element.textContent = "无法渲染，请检查语法或长度。\n" + source;
    }
  }, 180);
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}
