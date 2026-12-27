import { createHash, randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/better-sqlite3";
import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import {
  categories,
  tags,
  posts,
  postCategories,
  postTags,
  media,
  variants,
  importedFiles,
  migrationMappings,
  publicIds,
} from "@/core/database/schema";
import type { Options, Source } from "./model";

export type DB = ReturnType<typeof drizzle<Record<string, never>>>;
export type Mapping = typeof migrationMappings.$inferSelect;
export type Kind = "post" | "category" | "tag" | "image" | "file";
export const hash = (data: unknown) =>
  createHash("sha256")
    .update(Buffer.isBuffer(data) ? data : JSON.stringify(data))
    .digest("hex");
export function snapshot(db: DB, kind: Kind, id: string) {
  switch (kind) {
    case "post": {
      const post = db.select().from(posts).where(eq(posts.id, id)).get();
      if (!post) return null;
      const categories = db
        .select()
        .from(postCategories)
        .where(eq(postCategories.postId, id))
        .orderBy(postCategories.categoryId)
        .all();
      const tags = db
        .select()
        .from(postTags)
        .where(eq(postTags.postId, id))
        .orderBy(postTags.tagId)
        .all();
      return { post, categories, tags };
    }
    case "category":
      return (
        db.select().from(categories).where(eq(categories.id, id)).get() ?? null
      );
    case "tag":
      return db.select().from(tags).where(eq(tags.id, id)).get() ?? null;
    case "image": {
      const item = db.select().from(media).where(eq(media.id, id)).get();
      return item
        ? {
            item,
            variants: db
              .select()
              .from(variants)
              .where(eq(variants.mediaId, id))
              .orderBy(variants.name)
              .all(),
          }
        : null;
    }
    case "file": {
      const file = db
        .select()
        .from(importedFiles)
        .where(eq(importedFiles.id, id))
        .get();
      return file ? { id, name: file.name, checksum: hash(file.bytes) } : null;
    }
  }
}
export type Change = {
  kind: Kind;
  key: number;
  id: string;
  sourceHash: string;
  previous?: Mapping;
  owned: boolean;
  legacyPath: string | null;
  write: (db: DB) => void;
};
export class Plan {
  images = new Map<
    string,
    { original: Buffer; display: Buffer; thumb: Buffer }
  >();
  db: DB;
  mappings = new Map<string, Mapping>();
  changes: Change[] = [];
  errors: string[] = [];
  warnings: string[];
  counts: Record<string, number> = {};
  seen = new Set<string>();
  ids = new Map<number, { id: string; publicId: number }>();
  constructor(
    public sqlite: Database.Database,
    public source: Source,
    public options: Options,
  ) {
    this.db = drizzle(sqlite);
    this.warnings = [...source.warnings];
    for (const m of this.db
      .select()
      .from(migrationMappings)
      .where(eq(migrationMappings.sourceId, source.id))
      .all())
      this.mappings.set(m.kind + ":" + m.sourceKey, m);
    const used = new Set(
      this.db
        .select()
        .from(publicIds)
        .all()
        .map((p) => p.id),
    );
    let next = 0;
    for (const id of used) next = Math.max(next, id);
    for (const e of source.entries) next = Math.max(next, e.cid);
    for (const e of source.entries) {
      const prev = this.previous("post", e.cid);
      const id = prev?.targetId ?? randomUUID();
      const old = prev
        ? this.db
            .select({ id: posts.publicId })
            .from(posts)
            .where(eq(posts.id, id))
            .get()
        : undefined;
      const publicId = old?.id ?? (used.has(e.cid) ? ++next : e.cid);
      if (publicId !== e.cid)
        this.warnings.push("Remap cid " + e.cid + " -> " + publicId);
      this.ids.set(e.cid, { id, publicId });
    }
  }
  previous(kind: Kind, key: number) {
    return this.mappings.get(kind + ":" + key);
  }
  count(action: string) {
    this.counts[action] = (this.counts[action] ?? 0) + 1;
  }
  add(
    kind: Kind,
    key: number,
    id: string,
    data: unknown,
    write: Change["write"],
    owned = true,
    legacyPath: string | null = null,
  ) {
    const name = kind + ":" + key;
    if (this.seen.has(name)) throw Error("Duplicate key " + name);
    this.seen.add(name);
    const previous = this.previous(kind, key),
      sourceHash = hash(data);
    if (previous) {
      const current = snapshot(this.db, kind, id);
      if (!current || hash(current) !== previous.targetHash) {
        this.errors.push("Target changed or missing: " + name);
        return;
      }
      if (
        previous.sourceHash === sourceHash &&
        previous.legacyPath === legacyPath
      ) {
        this.count(kind + ".unchanged");
        return;
      }
      if (kind !== "post" || !this.options.update) {
        this.errors.push(
          "Source changed: " +
            name +
            (kind === "post"
              ? " (review --update)"
              : " (manual review required)"),
        );
        return;
      }
    }
    if (this.options.action === "verify")
      this.errors.push("Not imported: " + name);
    this.count(kind + (previous ? ".update" : owned ? ".create" : ".reuse"));
    this.changes.push({
      kind,
      key,
      id,
      sourceHash,
      previous,
      write,
      owned,
      legacyPath,
    });
  }
  report() {
    return {
      sourceId: this.source.id,
      counts: this.counts,
      changes: this.changes.length,
      errors: this.errors,
      warnings: this.warnings,
      publicIds: Object.fromEntries(
        [...this.ids].map(([k, v]) => [k, v.publicId]),
      ),
      authors: this.source.authors,
      authorIds: Object.fromEntries(
        this.source.entries.map((e) => [e.cid, e.authorId]),
      ),
    };
  }
}
