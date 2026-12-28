import { pageTemplates } from "@/themes/default/manifest";
import { z } from "zod";
import { blocks } from "../editor/blocks";
export { blocks };
export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[\p{L}\p{N}_-]*$/u);
const ids = z
  .array(z.uuid())
  .max(50)
  .refine((v) => new Set(v).size === v.length);
const fields = z.strictObject({
  title: z.string().trim().min(1).max(200),
  slug,
  excerpt: z.string().max(500),
  visibility: z.enum(["public", "private", "unlisted"]),
  contentJson: blocks,
  contentSchemaVersion: z.union([z.literal(1), z.literal(2)]),
  categoryIds: ids,
  tagIds: ids,
  seoTitle: z.string().max(200),
  seoDescription: z.string().max(500),
  allowComments: z.boolean(),
  pageNav: z.boolean(),
  pageTemplate: z.string().refine((v) => Object.hasOwn(pageTemplates, v)),
});
export const version = z.strictObject({ version: z.int().positive() });
export const edit = fields.partial().extend(version.shape);
export const draft = fields.partial().extend({
  title: fields.shape.title,
  type: z.enum(["post", "page", "note"]).default("post"),
  status: z.literal("draft").optional(),
});
export const paging = z.object({
  type: z.enum(["", "post", "page", "note"]).optional(),
  status: z
    .enum(["", "draft", "published", "scheduled", "archived"])
    .optional(),
  visibility: z.enum(["", "public", "unlisted", "private"]).optional(),
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).default(""),
  sort: z.enum(["asc", "desc"]).default("desc"),
});
export const numberId = z
  .string()
  .regex(/^[1-9]\d{0,15}$/)
  .transform(Number)
  .pipe(z.int().positive());
export const pathFor = (id: number) => "/archives/" + id + "/";
const reserved = new Set([
  "admin",
  "api",
  "archives",
  "series",
  "categories",
  "tags",
  "downloads",
  "search",
  "collections",
  "_next",
  "_not-found",
  "feed",
  "rss",
  "sitemap",
  "robots",
  "uploads",
  "media",
  "favicon",
  "assets",
]);
export function validPageSlug(value: string) {
  return (
    !!value &&
    slug.safeParse(value).success &&
    !reserved.has(value.toLowerCase())
  );
}
export function contentPath(row: {
  type: string;
  slug: string;
  publicId: number;
}) {
  return row.type === "page" && validPageSlug(row.slug)
    ? "/" + row.slug
    : pathFor(row.publicId);
}
export type Kind = "categories" | "tags";
export const term = z.strictObject({
  name: z.string().trim().min(1).max(60),
  slug: slug.refine(Boolean),
  parentId: z.uuid().nullable().optional(),
});
export const statusLabels = {
  draft: "草稿",
  published: "已发布",
  scheduled: "定时发布",
  archived: "已归档",
};
export const typeLabels = { post: "文章", page: "页面", note: "笔记" };
export const visibilityLabels = {
  public: "公开",
  private: "私密",
  unlisted: "仅链接",
};
