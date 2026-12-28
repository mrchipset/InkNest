import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { check } from "../../core/database";
import { registerKnowledge } from "../knowledge/text";

export const databasePath = "database/cms.sqlite";

export async function snapshot(source: string, destination: string) {
  const db = new Database(source, { readonly: true, fileMustExist: true });
  try {
    await db.backup(destination);
  } finally {
    db.close();
  }
  // Keep a portable single-file database. connect() restores WAL on startup.
  const copy = new Database(destination, { fileMustExist: true });
  try {
    if (copy.pragma("journal_mode=DELETE", { simple: true }) !== "delete")
      throw Error("Unable to seal snapshot");
  } finally {
    copy.close();
  }
}

type MediaFile = { key: string; bytes: number; checksum: string | null };
// Drizzle records the raw SQL hash, so a Windows checkout may differ only by line endings.
function matchesMigration(
  m: ReturnType<typeof readMigrationFiles>[number],
  hash: string,
) {
  if (m.hash === hash) return true;
  const sql = m.sql.join("--> statement-breakpoint").replaceAll("\r\n", "\n");
  return [sql, sql.replaceAll("\n", "\r\n")].some(
    (text) => createHash("sha256").update(text).digest("hex") === hash,
  );
}
export function inspectSnapshot(file: string) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    registerKnowledge(db);
    const migrations = readMigrationFiles({ migrationsFolder: "drizzle" });
    const installed = db
      .prepare("SELECT created_at, hash FROM __drizzle_migrations ORDER BY id")
      .all() as { created_at: number; hash: string }[];
    if (
      installed.length !== migrations.length ||
      migrations.some(
        (m, i) =>
          installed[i].created_at !== m.folderMillis ||
          !matchesMigration(m, installed[i].hash),
      )
    )
      throw Error(
        "Incompatible database migrations. Use the matching InkNest revision.",
      );
    check(db);
    const files = db
      .prepare(
        `
     SELECT storage_key AS key, size_bytes AS bytes, checksum_sha256 AS checksum FROM media
     UNION ALL SELECT storage_key, size_bytes, NULL FROM media_variants
   `,
      )
      .all() as MediaFile[];
    const invalid = db
      .prepare(
        `
     SELECT m.id FROM media m WHERE m.storage_key <> m.id || '/original'
       OR (SELECT count(*) FROM media_variants v WHERE v.media_id=m.id
           AND v.name IN ('display','thumb') AND v.storage_key=m.id || '/' || v.name) <> 2
     LIMIT 1
   `,
      )
      .get();
    if (
      invalid ||
      files.some(
        (f) => !/^[a-f0-9-]{36}\/(original|display|thumb)$/.test(f.key),
      )
    )
      throw Error("Invalid media records");
    return { schema: migrations.at(-1)!.folderMillis, files };
  } finally {
    db.close();
  }
}
