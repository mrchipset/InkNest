import "server-only";
import { and, eq, isNull, desc, inArray, count, like } from "drizzle-orm";
import { database } from "@/core/database";
import { media, variants, refs, posts } from "@/core/database/schema";
import { Failure } from "@/core/http";
import { flatten, imageId, type ContentBlock } from "../editor/blocks";
type Tx = Parameters<
  Parameters<ReturnType<typeof database>["transaction"]>[0]
>[0];
export function syncImages(
  tx: Tx | ReturnType<typeof database>,
  postId: string,
  rows: ContentBlock[],
  revisionId?: string,
) {
  if (!revisionId)
    tx.delete(refs)
      .where(and(eq(refs.postId, postId), isNull(refs.revisionId)))
      .run();
  const images = flatten(rows).flatMap((block, i) => {
    const mediaId = imageId(block.props?.url);
    return mediaId
      ? [
          {
            id: crypto.randomUUID(),
            postId,
            revisionId,
            mediaId,
            blockId: block.id ?? String(i),
          },
        ]
      : [];
  });
  if (!images.length) return;
  const ids = [...new Set(images.map((r) => r.mediaId))];
  if (
    tx.select({ id: media.id }).from(media).where(inArray(media.id, ids)).all()
      .length !== ids.length
  )
    throw new Failure(422, "IMAGE_MISSING", "图片不存在，请重新上传");
  for (let i = 0; i < images.length; i += 100)
    tx.insert(refs)
      .values(images.slice(i, i + 100))
      .run();
}
export function add(
  row: typeof media.$inferInsert,
  sizes: (typeof variants.$inferInsert)[],
  onInsert?: (id: string) => void,
) {
  database().transaction((tx) => {
    tx.insert(media).values(row).run();
    tx.insert(variants).values(sizes).run();
    onInsert?.(row.id);
  });
}
export function get(id: string) {
  return database().select().from(media).where(eq(media.id, id)).get();
}
export function variant(id: string, name: string) {
  return database()
    .select()
    .from(variants)
    .where(and(eq(variants.mediaId, id), eq(variants.name, name)))
    .get();
}
export function list(page: number, pageSize: number, q: string) {
  const filter = like(media.originalName, "%" + q + "%");
  const db = database();
  return {
    rows: db
      .select()
      .from(media)
      .where(filter)
      .orderBy(desc(media.createdAt), media.id)
      .limit(pageSize)
      .offset((page - 1) * pageSize)
      .all(),
    total: db.select({ n: count() }).from(media).where(filter).get()!.n,
  };
}
export function usage(id: string) {
  return database()
    .select({
      postId: refs.postId,
      title: posts.title,
      revisionId: refs.revisionId,
      blockId: refs.blockId,
    })
    .from(refs)
    .innerJoin(posts, eq(refs.postId, posts.id))
    .where(eq(refs.mediaId, id))
    .all();
}
export function remove(id: string) {
  database().transaction(
    (tx) => {
      if (tx.select().from(refs).where(eq(refs.mediaId, id)).limit(1).get())
        throw new Failure(409, "IN_USE", "正文或历史版本仍引用这张图片");
      tx.delete(variants).where(eq(variants.mediaId, id)).run();
      tx.delete(media).where(eq(media.id, id)).run();
    },
    { behavior: "immediate" },
  );
}
export function describe(id: string, altText: string) {
  database().update(media).set({ altText }).where(eq(media.id, id)).run();
}
