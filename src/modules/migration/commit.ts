import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { config } from "@/core/config";
import { check } from "@/core/database";
import {
  migrationChanges,
  migrationMappings,
  migrationRuns,
} from "@/core/database/schema";
import { inside } from "./typecho";
import { hash, snapshot, type Plan } from "./plan";

export async function backup(db: Database.Database) {
  const { root } = config();
  mkdirSync(path.join(root, "backups"), { recursive: true });
  const file = path.join(
    inside(root, "backups"),
    "migration-" + randomUUID() + ".sqlite",
  );
  await db.backup(file);
  const copy = new Database(file, { readonly: true });
  try {
    check(copy);
  } finally {
    copy.close();
  }
  return file;
}
export async function commit(plan: Plan, version: unknown) {
  const { sqlite, db, source } = plan;
  const runId = randomUUID();
  const report = { runId, backup: await backup(sqlite), ...plan.report() };
  const created: string[] = [];
  db.insert(migrationRuns)
    .values({
      id: runId,
      sourceId: source.id,
      startedAt: Date.now(),
      status: "running",
      summary: report,
    })
    .run();
  try {
    if (plan.images.size) {
      const { root } = config();
      mkdirSync(path.join(root, "uploads"), { recursive: true });
      const uploads = inside(root, "uploads");
      for (const [id, parts] of plan.images) {
        const dir = path.join(uploads, id);
        mkdirSync(dir);
        created.push(dir);
        for (const [name, bytes] of Object.entries(parts))
          writeFileSync(path.join(dir, name), bytes, { flag: "wx" });
      }
    }
    sqlite
      .transaction(() => {
        if (sqlite.pragma("data_version", { simple: true }) !== version)
          throw Error(
            "Target changed during planning. Retry without concurrent writers.",
          );
        for (const [position, c] of plan.changes.entries()) {
          const { kind, id, previous, owned } = c;
          const before = previous ? snapshot(db, kind, id) : null;
          db.insert(migrationChanges)
            .values({
              runId,
              position,
              kind,
              targetId: id,
              before,
              previousMapping: previous ?? null,
              owned,
            })
            .run();
          c.write(db);
          const row = {
            sourceId: source.id,
            kind,
            sourceKey: String(c.key),
            targetId: id,
            runId,
            sourceHash: c.sourceHash,
            targetHash: hash(snapshot(db, kind, id)),
            legacyPath: c.legacyPath,
          };
          db.insert(migrationMappings)
            .values(row)
            .onConflictDoUpdate({
              target: [
                migrationMappings.sourceId,
                migrationMappings.kind,
                migrationMappings.sourceKey,
              ],
              set: row,
            })
            .run();
        }
        db.update(migrationRuns)
          .set({ status: "completed", finishedAt: Date.now() })
          .where(eq(migrationRuns.id, runId))
          .run();
      })
      .immediate();
    return report;
  } catch (e) {
    db.update(migrationRuns)
      .set({
        status: "failed",
        finishedAt: Date.now(),
        summary: { ...report, errors: ["Transaction failed"] },
      })
      .where(eq(migrationRuns.id, runId))
      .run();
    for (const dir of created) rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}
