export function info(value = "text") {
  const [raw, ...parts] = value.trim().split(/\s+/);
  const language = raw?.replace(/[^\w+#.-]/g, "") || "text";
  const file = parts.find((p) => /^file=[\p{L}\p{N}._/-]+$/u.test(p))?.slice(5);
  const group = parts
    .find((p) => /^group=[\p{L}\p{N}._-]+$/u.test(p))
    ?.slice(6);
  const ranges = parts.find((p) => /^\{\d+(-\d+)?(,\d+(-\d+)?)*\}$/.test(p));
  const lines =
    ranges
      ?.slice(1, -1)
      .split(",")
      .map((r) => r.split("-").map(Number)) ?? [];
  return {
    language,
    file,
    group,
    lines,
    fence: [language, file && "file=" + file, ranges, group && "group=" + group]
      .filter(Boolean)
      .join(" "),
  };
}
export function tokensByLine(
  source: string,
  tokens: { from: number; to: number; className: string }[],
) {
  const runs = tokens.length
    ? tokens
    : [{ from: 0, to: source.length, className: "" }];
  const rows: { text: string; className: string }[][] = [[]];
  for (const { from, to, className } of runs) {
    const parts = source.slice(from, to).split("\n");
    parts.forEach((text, i) => {
      if (i) rows.push([]);
      if (text) rows[rows.length - 1].push({ text, className });
    });
  }
  return rows;
}
