import "server-only";
import { database } from "@/core/database";
import { posts } from "@/core/database/schema";
import { and, eq, isNull, asc } from "drizzle-orm";
import { publishDue } from "./repository";
export function listPages() {
  publishDue();
  return database()
    .select({
      id: posts.id,
      publicId: posts.publicId,
      title: posts.title,
      status: posts.status,
      visibility: posts.visibility,
      slug: posts.slug,
      version: posts.version,
    })
    .from(posts)
    .where(and(eq(posts.type, "page"), isNull(posts.deletedAt)))
    .orderBy(asc(posts.publicId))
    .all();
}
