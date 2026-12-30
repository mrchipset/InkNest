import "server-only";
import { logEvent } from "@/core/events";
import { recoveryState } from "@/core/recovery";
import { retarget } from "../knowledge/rename";
import { normalizeTarget } from "../knowledge/wiki";
import {
  and,
  eq,
  asc,
  desc,
  count,
  isNull,
  isNotNull,
  lte,
  inArray,
  sql,
} from "drizzle-orm";
import type { z } from "zod";
import { syncImages } from "../media/repository";
import { revisions, refs } from "@/core/database/schema";
import { database } from "@/core/database";
import {
  posts,
  migrationMappings,
  publicIds,
  categories,
  tags,
  postCategories as pc,
  postTags as pt,
} from "@/core/database/schema";
import { Failure } from "@/core/http";
import { validPageSlug } from "./model";
import type { paging, Kind, term } from "./model";

type Row = typeof posts.$inferSelect;
type Links = { categoryIds?: string[]; tagIds?: string[] };
type Tx = Parameters<
  Parameters<ReturnType<typeof database>["transaction"]>[0]
>[0];
export const missing = () => new Failure(404, "NOT_FOUND", "内容不存在");
const invalid = () => new Failure(422, "INVALID_RELATION", "请检查分类与标签");
const conflict = () =>
  new Failure(409, "CONFLICT", "内容已发生变化，请刷新后重试");
function link(tx: Tx, id: string, { categoryIds, tagIds }: Links) {
  if (categoryIds) {
    tx.delete(pc).where(eq(pc.postId, id)).run();
    if (categoryIds.length) {
      if (
        tx
          .select()
          .from(categories)
          .where(inArray(categories.id, categoryIds))
          .all().length !== categoryIds.length
      )
        throw invalid();
      tx.insert(pc)
        .values(categoryIds.map((categoryId) => ({ postId: id, categoryId })))
        .run();
    }
  }
  if (tagIds) {
    tx.delete(pt).where(eq(pt.postId, id)).run();
    if (tagIds.length) {
      if (
        tx.select().from(tags).where(inArray(tags.id, tagIds)).all().length !==
        tagIds.length
      )
        throw invalid();
      tx.insert(pt)
        .values(tagIds.map((tagId) => ({ postId: id, tagId })))
        .run();
    }
  }
}
export function pageOwner(slug: string) {
  return database()
    .select({ id: posts.id, publicId: posts.publicId })
    .from(posts)
    .where(and(eq(posts.type, "page"), eq(posts.slug, slug)))
    .orderBy(asc(posts.publicId))
    .limit(1)
    .get();
}
function checkPath(type: string, name: string | undefined, id: string) {
  if (type !== "page" || !name) return;
  if (!validPageSlug(name))
    throw new Failure(
      422,
      "PAGE_PATH_RESERVED",
      "此地址由系统保留，请换一个页面别名",
    );
  const owner = pageOwner(name);
  if (owner && owner.id !== id)
    throw new Failure(
      422,
      "PAGE_PATH_TAKEN",
      "此页面地址已使用，请检查其他页面及回收站",
    );
}
export function create(
  data: Omit<typeof posts.$inferInsert, "publicId">,
  links: Links,
) {
  database().transaction((tx) => {
    checkPath(data.type, data.slug, data.id);
    const { id } = tx.insert(publicIds).values({}).returning().get();
    tx.insert(posts)
      .values({ ...data, publicId: id })
      .run();
    link(tx, data.id, links);
    syncImages(tx, data.id, data.contentJson);
  });
}
export function update(
  row: Row,
  version: number,
  changes: Partial<Omit<Row, "id" | "publicId" | "authorId">>,
  links: Links = {},
) {
  database().transaction((tx) => {
    if (changes.slug !== row.slug) checkPath(row.type, changes.slug, row.id);
    if (row.type === "note" && changes.title && changes.title !== row.title) {
      const name = normalizeTarget(row.title);
      const sources = tx
        .select()
        .from(posts)
        .where(
          and(
            eq(posts.type, "note"),
            sql`${posts.id} IN (SELECT source_id FROM resolved_links WHERE target_id=${row.id} AND target_key IN (${name},${"#" + row.publicId}))`,
          ),
        )
        .all();
      const unique = !!tx.get(
        sql`SELECT 1 FROM knowledge_names WHERE name=${name} GROUP BY name HAVING count(*)=1 AND min(post_id)=${row.id}`,
      );
      for (const source of sources) {
        const self = source.id === row.id;
        const contentJson = retarget(
          self ? (changes.contentJson ?? row.contentJson) : source.contentJson,
          row.title,
          changes.title,
          row.publicId,
          unique,
        );
        if (!contentJson) continue;
        if (self) changes.contentJson = contentJson;
        else write(tx, source, source.version, { contentJson }, {});
      }
    }
    write(tx, row, version, changes, links);
  });
}
function write(
  tx: Tx,
  row: Row,
  version: number,
  changes: Parameters<typeof update>[2],
  links: Links,
) {
  const result = tx
    .update(posts)
    .set({ ...changes, updatedAt: Date.now(), version: version + 1 })
    .where(and(eq(posts.id, row.id), eq(posts.version, version)))
    .run();
  if (!result.changes) throw conflict();
  link(tx, row.id, links);
  if (
    changes.title !== undefined ||
    changes.contentJson !== undefined ||
    changes.excerpt !== undefined
  ) {
    const revisionId = crypto.randomUUID();
    const { version, title, excerpt, contentJson, contentSchemaVersion } = row;
    tx.insert(revisions)
      .values({
        id: revisionId,
        postId: row.id,
        version,
        title,
        excerpt,
        contentJson,
        contentSchemaVersion,
        createdAt: Date.now(),
      })
      .run();
    syncImages(tx, row.id, row.contentJson, revisionId);
  }
  if (changes.contentJson) syncImages(tx, row.id, changes.contentJson);
}
export function find(id: string) {
  publishDue();
  const row = database().select().from(posts).where(eq(posts.id, id)).get();
  if (!row) throw missing();
  return row;
}
export function relations(id: string) {
  const db = database();
  return {
    categories: db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(categories)
      .innerJoin(pc, eq(pc.categoryId, categories.id))
      .where(eq(pc.postId, id))
      .all(),
    tags: db
      .select({ id: tags.id, name: tags.name, slug: tags.slug })
      .from(tags)
      .innerJoin(pt, eq(pt.tagId, tags.id))
      .where(eq(pt.postId, id))
      .all(),
  };
}
export function visible(direct: boolean) {
  return and(
    isNull(posts.deletedAt),
    eq(posts.status, "published"),
    lte(posts.publishedAt, Date.now()),
    direct ? inArray(posts.type, ["post", "page"]) : eq(posts.type, "post"),
    direct
      ? inArray(posts.visibility, ["public", "unlisted"])
      : eq(posts.visibility, "public"),
  );
}
export function discoverable() {
  return and(visible(true), eq(posts.visibility, "public"));
}
export function published(id: number, publicOnly = false) {
  publishDue();
  return database()
    .select()
    .from(posts)
    .where(
      and(publicOnly ? discoverable() : visible(true), eq(posts.publicId, id)),
    )
    .get();
}
export function legacyTarget(path: string) {
  const db = database();
  const match = /^\/archives\/(\d+)\/$/.exec(path);
  if (
    match &&
    db
      .select({ id: posts.id })
      .from(posts)
      .where(eq(posts.publicId, Number(match[1])))
      .get()
  )
    return;
  return db
    .select({ id: posts.publicId })
    .from(migrationMappings)
    .innerJoin(posts, eq(posts.id, migrationMappings.targetId))
    .where(
      and(
        eq(migrationMappings.kind, "post"),
        eq(migrationMappings.legacyPath, path),
        visible(true),
      ),
    )
    .get()?.id;
}
export function list(
  query: z.infer<typeof paging>,
  scope: "public" | "admin" | "trash",
) {
  publishDue();
  const db = database();
  const {
    id,
    publicId,
    title,
    slug,
    excerpt,
    type,
    status,
    visibility,
    updatedAt,
    publishedAt,
    version,
  } = posts;
  const { page, pageSize, q, sort } = query;
  const order = sort === "desc" ? desc : asc;
  const where = and(
    scope === "public"
      ? visible(false)
      : scope === "trash"
        ? isNotNull(posts.deletedAt)
        : and(isNull(posts.deletedAt), inArray(type, ["page", "post"])),
    q ? sql`instr(lower(${title}),lower(${q})) > 0` : undefined,
    query.status ? eq(status, query.status) : undefined,
    query.type ? eq(type, query.type) : undefined,
    query.visibility ? eq(visibility, query.visibility) : undefined,
  );
  const total = db.select({ n: count() }).from(posts).where(where).get()!.n;
  const rows = db
    .select({
      id,
      publicId,
      title,
      slug,
      excerpt,
      type,
      status,
      visibility,
      updatedAt,
      publishedAt,
      version,
    })
    .from(posts)
    .where(where)
    .orderBy(
      order(scope === "public" ? publishedAt : updatedAt),
      order(publicId),
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize)
    .all();
  return { rows, meta: { page, pageSize, total } };
}
export function terms(kind: Kind, onlyPublic = false) {
  publishDue();
  const db = database();
  if (!onlyPublic)
    return kind === "categories"
      ? db.select().from(categories).orderBy(categories.name).all()
      : db.select().from(tags).orderBy(tags.name).all();
  if (kind === "categories")
    return db
      .selectDistinct({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(categories)
      .innerJoin(pc, eq(categories.id, pc.categoryId))
      .innerJoin(posts, eq(posts.id, pc.postId))
      .where(visible(false))
      .all();
  return db
    .selectDistinct({ id: tags.id, name: tags.name, slug: tags.slug })
    .from(tags)
    .innerJoin(pt, eq(tags.id, pt.tagId))
    .innerJoin(posts, eq(posts.id, pt.postId))
    .where(visible(false))
    .all();
}
export function writeTerm(
  kind: Kind,
  id: string,
  data: z.infer<typeof term> | null,
  create = false,
) {
  const table = kind === "categories" ? categories : tags;
  const db = database();
  const existing = db.select().from(table).where(eq(table.id, id)).get();
  if (!create && !existing) throw missing();
  if (!data) {
    const used =
      kind === "categories"
        ? db.select().from(pc).where(eq(pc.categoryId, id)).get() ||
          db.select().from(categories).where(eq(categories.parentId, id)).get()
        : db.select().from(pt).where(eq(pt.tagId, id)).get();
    if (used) throw new Failure(409, "IN_USE", "仍有内容或子分类在使用");
    db.delete(table).where(eq(table.id, id)).run();
    return { id };
  }
  const duplicate = db
    .select()
    .from(table)
    .where(eq(table.slug, data.slug))
    .get();
  if (duplicate && duplicate.id !== id)
    throw new Failure(409, "DUPLICATE", "别名已存在");
  if (kind === "categories") {
    const parents = new Map(
      db
        .select()
        .from(categories)
        .all()
        .map((c) => [c.id, c.parentId]),
    );
    const seen = new Set([id]);
    let next = data.parentId;
    while (next) {
      if (!parents.has(next) || seen.has(next)) throw invalid();
      seen.add(next);
      next = parents.get(next);
    }
    if (create)
      db.insert(categories)
        .values({ ...data, id })
        .run();
    else db.update(categories).set(data).where(eq(categories.id, id)).run();
  } else {
    if (data.parentId !== undefined) throw invalid();
    const values = { name: data.name, slug: data.slug };
    if (create)
      db.insert(tags)
        .values({ id, ...values })
        .run();
    else db.update(tags).set(values).where(eq(tags.id, id)).run();
  }
  return db.select().from(table).where(eq(table.id, id)).get();
}

// Shared by the background timer and the on-read fallback.
export function publishDue() {
  if (recoveryState().maintenance) return 0;
  const db = database();
  const due = and(
    eq(posts.status, "scheduled"),
    inArray(posts.type, ["page", "post"]),
    isNull(posts.deletedAt),
    lte(posts.scheduledAt, Date.now()),
  );
  if (db.select({ id: posts.id }).from(posts).where(due).limit(1).get()) {
    const { changes } = db
      .update(posts)
      .set({
        status: "published",
        publishedAt: posts.scheduledAt,
        scheduledAt: null,
        updatedAt: Date.now(),
        version: sql`${posts.version} + 1`,
      })
      .where(due)
      .run();
    if (changes)
      logEvent({
        module: "scheduler",
        event: "published",
        status: 200,
        count: changes,
      });
    return changes;
  }
  return 0;
}

export function publicImage(id: string) {
  publishDue();
  return !!database()
    .select({ id: refs.id })
    .from(refs)
    .innerJoin(posts, eq(posts.id, refs.postId))
    .where(and(eq(refs.mediaId, id), isNull(refs.revisionId), visible(true)))
    .limit(1)
    .get();
}
export function publicDownload(url: string) {
  return !!database()
    .select({ id: posts.id })
    .from(posts)
    .where(
      and(
        visible(true),
        sql`EXISTS (SELECT 1 FROM json_tree(${posts.contentJson}) WHERE key='href' AND value=${url})`,
      ),
    )
    .limit(1)
    .get();
}
export function history(id: string) {
  return database()
    .select({
      id: revisions.id,
      version: revisions.version,
      createdAt: revisions.createdAt,
      title: revisions.title,
    })
    .from(revisions)
    .where(eq(revisions.postId, id))
    .orderBy(desc(revisions.version))
    .all();
}
export function revision(id: string, key: string) {
  const item = database()
    .select()
    .from(revisions)
    .where(and(eq(revisions.postId, id), eq(revisions.id, key)))
    .get();
  if (!item) throw missing();
  return item;
}
