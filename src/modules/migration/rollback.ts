import { registerKnowledge } from "../knowledge/text";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { and, desc, eq, sql } from "drizzle-orm";
import { mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { config } from "@/core/config";
import {
  posts,
  postCategories,
  postTags,
  tags,
  categories,
  media,
  variants,
  importedFiles,
  migrationMappings,
  migrationChanges,
  migrationRuns,
  revisions,
} from "@/core/database/schema";
import { syncImages } from "../media/repository";
import { hash, snapshot, type Kind, type Mapping } from "./plan";
import { backup } from "./commit";
import { inside } from "./typecho";

function reverse(sqlite: Database.Database, runId: string) {
  const db = drizzle(sqlite);
  sqlite.pragma("foreign_keys=ON");
  return sqlite
    .transaction(() => {
      const batch = db
        .select()
        .from(migrationRuns)
        .where(eq(migrationRuns.id, runId))
        .get();
      if (batch?.status !== "completed")
        throw Error("Expected a completed run");
      const changes = db
        .select()
        .from(migrationChanges)
        .where(eq(migrationChanges.runId, runId))
        .orderBy(desc(migrationChanges.position))
        .all();
      const mappings = db
        .select()
        .from(migrationMappings)
        .where(eq(migrationMappings.runId, runId))
        .all();
      if (mappings.length !== changes.length)
        throw Error("Roll back later updates first");
      for (const m of mappings) {
        if (hash(snapshot(db, m.kind as Kind, m.targetId)) !== m.targetHash)
          throw Error(
            "Target changed after migration: " + m.kind + ":" + m.sourceKey,
          );
      }
      const images: string[] = [];
      db.delete(migrationMappings)
        .where(eq(migrationMappings.runId, runId))
        .run();
      for (const c of changes) {
        const id = c.targetId;
        if (c.previousMapping) {
          if (c.kind !== "post") throw Error("Unsupported change");
          const before = c.before as {
            post: typeof posts.$inferSelect;
            categories: (typeof postCategories.$inferSelect)[];
            tags: (typeof postTags.$inferSelect)[];
          };
          db.update(posts).set(before.post).where(eq(posts.id, id)).run();
          db.delete(postCategories).where(eq(postCategories.postId, id)).run();
          db.delete(postTags).where(eq(postTags.postId, id)).run();
          for (const row of before.categories)
            db.insert(postCategories).values(row).run();
          for (const row of before.tags) db.insert(postTags).values(row).run();
          syncImages(db, id, before.post.contentJson);
          db.insert(migrationMappings)
            .values(c.previousMapping as Mapping)
            .run();
          continue;
        }
        if (!c.owned) continue;
        if (
          db
            .select()
            .from(migrationMappings)
            .where(
              and(
                eq(migrationMappings.targetId, id),
                eq(migrationMappings.kind, c.kind),
              ),
            )
            .get()
        )
          throw Error("Target is shared with another import");
        switch (c.kind) {
          case "post":
            db.delete(posts).where(eq(posts.id, id)).run();
            break;
          case "category":
            db.delete(categories).where(eq(categories.id, id)).run();
            break;
          case "tag":
            db.delete(tags).where(eq(tags.id, id)).run();
            break;
          case "file":
          case "image": {
            const url =
              c.kind === "file"
                ? "/downloads/" + id
                : "/api/v1/media/" + id + "/file";
            if (
              db
                .select({ id: posts.id })
                .from(posts)
                .where(sql`instr(${posts.contentJson},${url})>0`)
                .get() ||
              db
                .select({ id: revisions.id })
                .from(revisions)
                .where(sql`instr(${revisions.contentJson},${url})>0`)
                .get()
            )
              throw Error("Attachment is still in use");
            if (c.kind === "file")
              db.delete(importedFiles).where(eq(importedFiles.id, id)).run();
            else {
              db.delete(variants).where(eq(variants.mediaId, id)).run();
              db.delete(media).where(eq(media.id, id)).run();
              images.push(id);
            }
            break;
          }
          default:
            throw Error("Unsupported migration change");
        }
      }
      db.update(migrationRuns)
        .set({ status: "rolled_back" })
        .where(eq(migrationRuns.id, runId))
        .run();
      return { changes: changes.length, images };
    })
    .immediate();
}

export async function rollback(runId: string, dryRun: boolean) {
  const { file, root } = config();
  const db = new Database(file, { readonly: dryRun, fileMustExist: true });
  registerKnowledge(db);
  const warnings: string[] = [];
  try {
    if (dryRun) {
      const temp = mkdtempSync(path.join(os.tmpdir(), "inknest-rollback-"));
      try {
        const copy = path.join(temp, "test.sqlite");
        await db.backup(copy);
        const rehearsal = new Database(copy);
        registerKnowledge(rehearsal);
        try {
          return {
            runId,
            dryRun,
            changes: reverse(rehearsal, runId).changes,
            warnings,
            errors: [],
          };
        } finally {
          rehearsal.close();
        }
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
    const saved = await backup(db);
    const { changes, images } = reverse(db, runId);
    for (const id of images) {
      try {
        const folder = saved + ".uploads";
        mkdirSync(folder, { recursive: true });
        const uploads = inside(root, "uploads");
        if (inside(uploads, id) !== path.join(uploads, id))
          throw Error("Unexpected image path");
        renameSync(path.join(uploads, id), path.join(folder, id));
      } catch {
        warnings.push("Unreferenced media left in uploads: " + id);
      }
    }
    return { runId, dryRun, changes, backup: saved, warnings, errors: [] };
  } finally {
    db.close();
  }
}
