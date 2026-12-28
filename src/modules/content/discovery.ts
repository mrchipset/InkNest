import "server-only";
import { and, desc, eq, isNull } from "drizzle-orm";
import { config } from "@/core/config";
import { database } from "@/core/database";
import { posts, refs } from "@/core/database/schema";
import { discoverable, publishDue } from "./repository";
import { contentPath } from "./model";
import { mediaURL } from "../editor/blocks";

export function markdownPath(id: number) {
  return "/archives/" + id + ".md";
}
export function absolute(path: string) {
  return new URL(path, config().APP_URL).href;
}
export function documents(type?: "post" | "page", limit?: number, offset = 0) {
  publishDue();
  const query = database()
    .select({
      publicId: posts.publicId,
      type: posts.type,
      slug: posts.slug,
      title: posts.title,
      excerpt: posts.excerpt,
      publishedAt: posts.publishedAt,
      updatedAt: posts.updatedAt,
    })
    .from(posts)
    .where(and(discoverable(), type ? eq(posts.type, type) : undefined))
    .orderBy(desc(posts.publishedAt), desc(posts.publicId));
  const rows =
    limit === undefined ? query.all() : query.limit(limit).offset(offset).all();
  const origin = config().APP_URL;
  return rows.map((row) => ({
    ...row,
    canonical: new URL(contentPath(row), origin).href,
    markdown: origin + markdownPath(row.publicId),
  }));
}
// Only current references on this public document may become image URLs.
export function documentImages(id: string) {
  const files = database()
    .select({ id: refs.mediaId })
    .from(refs)
    .innerJoin(posts, eq(posts.id, refs.postId))
    .where(and(discoverable(), eq(refs.postId, id), isNull(refs.revisionId)))
    .all();
  return new Set(files.map((f) => mediaURL(f.id)));
}
export function output(body: string | undefined, type: string) {
  return new Response(body ?? "Not Found", {
    status: body === undefined ? 404 : 200,
    headers: {
      "Content-Type":
        (body === undefined ? "text/plain" : type) + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
