import { flatten, type ContentBlock } from "../editor/blocks";
import { plain } from "../knowledge/text";
export type Section = {
  id: string;
  level: number;
  label: string;
  legacy: string;
};
export function headings(rows: ContentBlock[]) {
  const ids = new Map<ContentBlock, string>(),
    items: Section[] = [];
  const used = new Set<string>();
  for (const b of flatten(rows)) {
    if (b.type !== "heading") continue;
    const label = plain(b).trim();
    if (!label) continue;
    const base =
      "h-" +
      (label
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80) || "topic");
    let id = base,
      n = 1;
    while (used.has(id)) id = base + "-" + ++n;
    used.add(id);
    ids.set(b, id);
    items.push({
      label,
      id,
      legacy: "section-" + (items.length + 1),
      level: b.props?.level ?? 2,
    });
  }
  return { ids, items };
}
export function progress(top: number, height: number, viewport: number) {
  if (height <= viewport) return 1;
  return Math.min(1, Math.max(0, -top / (height - viewport)));
}
export type Bookmark = { fraction: number; anchor: string; offset: number };
export function bookmark(raw: string | null): Bookmark | null {
  try {
    const b = JSON.parse(raw ?? "null");
    if (
      b &&
      typeof b.anchor === "string" &&
      Number.isFinite(b.offset) &&
      Number.isFinite(b.fraction) &&
      b.fraction >= 0.05 &&
      b.fraction < 0.98
    )
      return b;
  } catch {}
  return null;
}
