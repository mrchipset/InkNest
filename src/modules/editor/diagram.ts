export const diagrams = [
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
      if (language === "math") {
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
