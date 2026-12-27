import type { Inline } from "./blocks";

export const callouts = [
  ["note", "笔记", "blue", "✎"],
  ["info", "信息", "blue", "ⓘ"],
  ["tip", "技巧", "teal", "✦", "hint", "important"],
  ["success", "成功", "green", "✓", "check", "done"],
  ["warning", "警告", "amber", "⚠", "caution", "attention"],
  ["danger", "危险", "red", "⛔︎", "error"],
  ["abstract", "摘要", "teal", "≡", "summary", "tldr"],
  ["todo", "待办", "blue", "☐"],
  ["question", "问题", "amber", "?", "help", "faq"],
  ["failure", "失败", "red", "✕", "fail", "missing"],
  ["bug", "缺陷", "red", "⚑"],
  ["example", "示例", "purple", "☷"],
  ["quote", "引言", "gray", "❝", "cite"],
] as const;

export function callout(text: string) {
  const match = /^\[!([a-z]+)\]([+-]?)[ \t]*/i.exec(text);
  if (!match) return;
  const key = match[1].toLowerCase();
  const spec = callouts.find(
    ([type, , , , ...aliases]) =>
      type === key || aliases.some((a) => a === key),
  );
  if (!spec) return;
  const [, label, tone, icon] = spec;
  const end = text.indexOf("\n");
  return {
    label,
    tone,
    icon,
    fold: match[2],
    foldOffset: match[1].length + 3,
    start: match[0].length,
    end: end < 0 ? text.length : end,
  };
}

// Slice by text offset without dropping links or styles across the title break.
export function splitCallout(value: Inline | string) {
  const content: Inline =
    typeof value === "string"
      ? [{ type: "text", text: value, styles: {} }]
      : value;
  const text = content
    .map((i) =>
      i.type === "text" ? i.text : i.content.map((t) => t.text).join(""),
    )
    .join("");
  const meta = callout(text);
  if (!meta) return;
  function slice(from: number, to: number) {
    let pos = 0;
    const result: Inline = [];
    for (const item of content) {
      const runs = item.type === "text" ? [item] : item.content;
      const parts = runs.flatMap((run) => {
        const text = run.text.slice(
          Math.max(0, from - pos),
          Math.max(0, to - pos),
        );
        pos += run.text.length;
        return text ? [{ ...run, text }] : [];
      });
      if (item.type === "text") result.push(...parts);
      else if (parts.length) result.push({ ...item, content: parts });
    }
    return result;
  }
  return {
    ...meta,
    title: slice(meta.start, meta.end),
    body: slice(meta.end + 1, text.length),
  };
}

// Markdown soft breaks otherwise collapse into spaces in BlockNote's HTML parser.
export function preserveCalloutLines(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  let inside = false,
    fence = "";
  return lines
    .map((line, i) => {
      if (fence) {
        if (line.trim().startsWith(fence) && /^(\x60+|~+)$/.test(line.trim()))
          fence = "";
        return line;
      }
      fence = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)?.[1] ?? "";
      const quote = /^ {0,3}>[ \t]?/.exec(line);
      inside = !!quote && (inside || !!callout(line.slice(quote[0].length)));
      if (inside && /^ {0,3}>/.test(lines[i + 1] ?? "") && !/\\$/.test(line))
        return line.trimEnd() + "  ";
      return line;
    })
    .join("\n");
}
