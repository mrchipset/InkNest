import { z } from "zod";

const color = z
  .string()
  .max(40)
  .regex(/^[\w #.,()%/-]+$/);
const styles = z
  .strictObject({
    bold: z.boolean(),
    italic: z.boolean(),
    strike: z.boolean(),
    underline: z.boolean(),
    code: z.boolean(),
    textColor: color,
    backgroundColor: color,
  })
  .partial();
const text = z.strictObject({
  type: z.literal("text"),
  text: z.string().max(100000),
  styles,
});
const href = z
  .string()
  .max(2048)
  .refine(
    (value) =>
      /^(https?:\/\/|mailto:|#|\/(?![\/\\]))/i.test(value) &&
      !/[\x00-\x1f]/.test(value),
  );
const inline = z.array(
  z.union([
    text,
    z.strictObject({ type: z.literal("link"), href, content: z.array(text) }),
  ]),
);
export type Inline = z.infer<typeof inline>;
const appearance = {
  textAlignment: z.enum(["left", "center", "right", "justify"]),
  backgroundColor: color,
  textColor: color,
};
const cell = z.strictObject({
  type: z.literal("tableCell"),
  content: inline,
  props: z
    .strictObject({
      ...appearance,
      colspan: z.int().positive().max(64),
      rowspan: z.int().positive().max(500),
    })
    .partial(),
});
const table = z.strictObject({
  type: z.literal("tableContent"),
  columnWidths: z.array(z.number().nullish()).max(64),
  headerRows: z.int().optional(),
  headerCols: z.int().optional(),
  rows: z
    .array(z.strictObject({ cells: z.array(z.union([inline, cell])).max(64) }))
    .min(1)
    .max(500),
});
export const mediaURL = (id: string) => "/api/v1/media/" + id + "/file";
export function imageId(url?: string) {
  const match = /^\/api\/v1\/media\/([a-f0-9-]+)\/file$/.exec(url ?? "");
  return z.uuid().safeParse(match?.[1]).data;
}
const props = z
  .strictObject({
    ...appearance,
    level: z.int().min(1).max(6),
    isToggleable: z.boolean(),
    start: z.int(),
    checked: z.boolean(),
    language: z.string().max(80),
    name: z.string().max(255),
    caption: z.string().max(2048),
    url: z.string().refine((v) => !!imageId(v)),
    showPreview: z.boolean(),
    previewWidth: z.number().positive().max(20000),
  })
  .partial();
const base = z.strictObject({
  id: z.string().min(1).max(128).optional(),
  type: z.enum([
    "paragraph",
    "heading",
    "bulletListItem",
    "numberedListItem",
    "checkListItem",
    "toggleListItem",
    "quote",
    "codeBlock",
    "image",
    "divider",
    "table",
  ]),
  props: props.optional(),
  content: z.union([inline, z.string().max(100000), table]).optional(),
});
export type ContentBlock = z.infer<typeof base> & { children?: ContentBlock[] };
const node: z.ZodType<ContentBlock> = base
  .extend({ children: z.lazy(() => z.array(node)).optional() })
  .refine((b) => {
    if (b.type === "image") return !!b.props?.url && b.content === undefined;
    if (b.props?.url) return false;
    if (b.type === "divider") return b.content === undefined;
    if (b.type === "table")
      return (
        !!b.content &&
        typeof b.content === "object" &&
        !Array.isArray(b.content)
      );
    return Array.isArray(b.content) || typeof b.content === "string";
  });
function bounded(value: unknown) {
  if (!Array.isArray(value)) return false;
  let count = 0;
  function valid(rows: unknown[], depth: number): boolean {
    if (depth > 12 || (count += rows.length) > 4000) return false;
    return rows.every(
      (row) =>
        !row ||
        typeof row !== "object" ||
        !("children" in row) ||
        !Array.isArray(row.children) ||
        valid(row.children, depth + 1),
    );
  }
  return valid(value, 0);
}
export const blocks = z
  .unknown()
  .refine(bounded)
  .pipe(z.array(node))
  .refine((rows) => {
    let length = 0;
    const ids = new Set<string>();
    for (const b of flatten(rows)) {
      if (b.id && ids.has(b.id)) return false;
      if (b.id) ids.add(b.id);
      const c = b.content;
      if (typeof c === "string") length += c.length;
      else if (Array.isArray(c))
        for (const i of c)
          length +=
            i.type === "text"
              ? i.text.length
              : i.content.reduce((n, t) => n + t.text.length, 0);
    }
    return length <= 100000;
  });
export function flatten(rows: ContentBlock[]): ContentBlock[] {
  return rows.flatMap((b) => [b, ...flatten(b.children ?? [])]);
}
export function legacy(rows: ContentBlock[]) {
  return rows.every(
    (b) =>
      b.type === "paragraph" &&
      typeof b.content === "string" &&
      !b.children &&
      !b.props &&
      !b.id,
  );
}
