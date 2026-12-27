import "server-only";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/core/database";
import {
  collections,
  collectionPosts as members,
  posts,
} from "@/core/database/schema";
import { Failure } from "@/core/http";
import { slug } from "../content/model";
import { missing, publishDue, visible } from "../content/repository";
const fields = z.strictObject({
  title: z.string().trim().min(1).max(80),
  slug: slug.refine(Boolean),
  description: z.string().trim().max(500),
  isPublic: z.boolean(),
});
export function listCollections() {
  return database()
    .select()
    .from(collections)
    .orderBy(desc(collections.updatedAt))
    .all();
}
export function publicCollections() {
  return database()
    .select({
      title: collections.title,
      description: collections.description,
      slug: collections.slug,
    })
    .from(collections)
    .where(eq(collections.isPublic, true))
    .orderBy(desc(collections.updatedAt))
    .all();
}
export function publicCollection(name: string) {
  publishDue();
  const row = database()
    .select()
    .from(collections)
    .where(and(eq(collections.slug, name), eq(collections.isPublic, true)))
    .get();
  if (!row) return;
  const entries = database()
    .select({ title: posts.title, publicId: posts.publicId })
    .from(members)
    .innerJoin(posts, eq(posts.id, members.postId))
    .where(and(eq(members.collectionId, row.id), visible(false)))
    .orderBy(asc(members.sortOrder))
    .all();
  return {
    title: row.title,
    description: row.description,
    slug: row.slug,
    entries,
  };
}
export function collection(id: string) {
  const row = database()
    .select()
    .from(collections)
    .where(eq(collections.id, z.uuid().parse(id)))
    .get();
  if (!row) throw missing();
  const entries = database()
    .select({ id: posts.id, title: posts.title, publicId: posts.publicId })
    .from(members)
    .innerJoin(posts, eq(posts.id, members.postId))
    .where(and(eq(members.collectionId, id), isNull(posts.deletedAt)))
    .orderBy(asc(members.sortOrder))
    .all();
  return { ...row, entries };
}
export function changeCollection(
  method: string,
  id?: string,
  sub?: string,
  input?: unknown,
) {
  const db = database();
  if (!id && method === "GET") return listCollections();
  if (id) z.uuid().parse(id);
  if (id && !sub && method === "GET") return collection(id);
  return db.transaction((tx) => {
    if (
      id &&
      !tx.select().from(collections).where(eq(collections.id, id)).get()
    )
      throw missing();
    if (id && !sub && method === "DELETE") {
      tx.delete(collections).where(eq(collections.id, id)).run();
      return { ok: true };
    }
    const now = Date.now();
    if (id && sub === "posts" && method === "PUT") {
      const { postIds } = z
        .strictObject({
          postIds: z
            .array(z.uuid())
            .max(500)
            .refine((a) => new Set(a).size === a.length),
        })
        .parse(input);
      if (
        postIds.length &&
        tx
          .select({ id: posts.id })
          .from(posts)
          .where(and(inArray(posts.id, postIds), isNull(posts.deletedAt)))
          .all().length !== postIds.length
      )
        throw missing();
      tx.delete(members).where(eq(members.collectionId, id)).run();
      if (postIds.length)
        tx.insert(members)
          .values(
            postIds.map((postId, sortOrder) => ({
              postId,
              sortOrder,
              collectionId: id,
            })),
          )
          .run();
      tx.update(collections)
        .set({ updatedAt: now })
        .where(eq(collections.id, id))
        .run();
      return collection(id);
    }
    if (!sub && ((!id && method === "POST") || (id && method === "PATCH"))) {
      const data = fields.parse(input);
      const existing = tx
        .select()
        .from(collections)
        .where(eq(collections.slug, data.slug))
        .get();
      if (existing && existing.id !== id)
        throw new Failure(409, "SLUG_EXISTS", "集合别名已使用");
      if (id)
        return tx
          .update(collections)
          .set({ ...data, updatedAt: now })
          .where(eq(collections.id, id))
          .returning()
          .get();
      return tx
        .insert(collections)
        .values({
          ...data,
          id: crypto.randomUUID(),
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
    }
    throw missing();
  });
}
