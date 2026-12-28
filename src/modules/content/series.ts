import "server-only";
import { and, eq, desc, inArray, count } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/core/database";
import { posts, series, chapters } from "@/core/database/schema";
import { Failure } from "@/core/http";
import { publishDue, visible } from "./repository";

export function manageSeries() {
  publishDue();
  const db = database();
  const choices = db
    .select({
      id: posts.id,
      publicId: posts.publicId,
      title: posts.title,
      status: posts.status,
      visibility: posts.visibility,
      deletedAt: posts.deletedAt,
      owner: chapters.seriesId,
    })
    .from(posts)
    .leftJoin(chapters, eq(posts.id, chapters.postId))
    .where(eq(posts.type, "post"))
    .orderBy(desc(posts.publicId))
    .all()
    .filter((p) => !p.deletedAt || p.owner);
  const groups = db.select().from(series).orderBy(series.rank, series.id).all();
  const links = db.select().from(chapters).orderBy(chapters.position).all();
  return {
    choices,
    groups: groups.map((g) => ({
      ...g,
      ids: links.filter((l) => l.seriesId === g.id).map((l) => l.postId),
    })),
  };
}
const key = z.strictObject({
  id: z.int().positive(),
  version: z.int().positive(),
});
const fields = z.strictObject({
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500),
  rank: z.int().min(0).max(9999),
  published: z.boolean(),
  featured: z.boolean(),
  ids: z
    .array(z.uuid())
    .max(1000)
    .refine((ids) => new Set(ids).size === ids.length),
});
const change = z.discriminatedUnion("action", [
  fields.extend({ action: z.literal("create") }),
  fields.extend({ ...key.shape, action: z.literal("update") }),
  key.extend({ action: z.literal("delete") }),
]);
export function changeSeries(input: unknown) {
  const data = change.parse(input);
  return database().transaction(
    (tx) => {
      const conflict = () =>
        new Failure(409, "SERIES_CHANGED", "专栏或文章已变化，请刷新后重试");
      if (data.action === "delete") {
        if (
          !tx
            .delete(series)
            .where(
              and(eq(series.id, data.id), eq(series.version, data.version)),
            )
            .run().changes
        )
          throw conflict();
        return { id: null };
      }
      const { title, description, rank, featured, published, ids } = data;
      const values = { title, description, rank, featured, published };
      const id =
        data.action === "create"
          ? tx.insert(series).values(values).returning().get().id
          : tx
              .update(series)
              .set({ ...values, version: data.version + 1 })
              .where(
                and(eq(series.id, data.id), eq(series.version, data.version)),
              )
              .returning()
              .get()?.id;
      if (!id) throw conflict();
      if (ids.length) {
        const selected = tx
          .select({ owner: chapters.seriesId, deleted: posts.deletedAt })
          .from(posts)
          .leftJoin(chapters, eq(posts.id, chapters.postId))
          .where(and(eq(posts.type, "post"), inArray(posts.id, ids)))
          .all();
        if (
          selected.length !== ids.length ||
          selected.some(
            (p) => p.owner !== id && (p.owner !== null || p.deleted !== null),
          )
        )
          throw conflict();
      }
      tx.delete(chapters).where(eq(chapters.seriesId, id)).run();
      if (ids.length)
        tx.insert(chapters)
          .values(
            ids.map((postId, position) => ({ postId, seriesId: id, position })),
          )
          .run();
      return { id };
    },
    { behavior: "immediate" },
  );
}
const metadata = {
  id: series.id,
  title: series.title,
  description: series.description,
  featured: series.featured,
};
export function seriesDirectory() {
  publishDue();
  return database()
    .select({ ...metadata, total: count() })
    .from(series)
    .innerJoin(chapters, eq(series.id, chapters.seriesId))
    .innerJoin(posts, eq(posts.id, chapters.postId))
    .where(and(eq(series.published, true), visible(false)))
    .groupBy(series.id)
    .orderBy(series.rank, series.id)
    .all();
}
export type Column = Omit<
  ReturnType<typeof seriesDirectory>[number],
  "total"
> & {
  items: { publicId: number; title: string }[];
};
export function publicSeries(filter?: { id?: number; post?: number }) {
  publishDue();
  const db = database();
  const owner =
    filter?.post === undefined
      ? undefined
      : db
          .select({ id: chapters.seriesId })
          .from(chapters)
          .innerJoin(posts, eq(posts.id, chapters.postId))
          .where(and(eq(posts.publicId, filter.post), visible(false)));
  const rows = db
    .select({
      ...metadata,
      publicId: posts.publicId,
      heading: posts.title,
    })
    .from(series)
    .innerJoin(chapters, eq(series.id, chapters.seriesId))
    .innerJoin(posts, eq(posts.id, chapters.postId))
    .where(
      and(
        eq(series.published, true),
        visible(false),
        filter?.id !== undefined ? eq(series.id, filter.id) : undefined,
        owner ? inArray(series.id, owner) : undefined,
      ),
    )
    .orderBy(series.rank, series.id, chapters.position)
    .all();
  const result = new Map<number, Column>();
  for (const { publicId, heading, ...details } of rows) {
    const group: Column = result.get(details.id) ?? { ...details, items: [] };
    group.items.push({ publicId, title: heading });
    result.set(group.id, group);
  }
  return [...result.values()];
}
