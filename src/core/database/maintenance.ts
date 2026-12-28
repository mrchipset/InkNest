import { mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { check, connect } from "./index";
import { config } from "../config";

export async function maintain(action: string) {
  const { file, base: root, state } = config();
  const existing = existsSync(file);
  if (state.active && !existing)
    throw Error(
      "Active database missing. Refusing to initialize an empty site.",
    );
  const preparing = action === "db:prepare";
  const upgrading = action === "db:migrate" || preparing;
  if (upgrading) mkdirSync(path.dirname(file), { recursive: true });
  const db = connect(file, upgrading);
  try {
    // A routine container restart should not create another full backup.
    if (
      preparing &&
      existing &&
      db.$client
        .prepare(
          "SELECT 1 FROM sqlite_master WHERE type='table' AND name='__drizzle_migrations'",
        )
        .get()
    ) {
      const latest = readMigrationFiles({ migrationsFolder: "drizzle" }).at(-1);
      const installed = db.$client
        .prepare("SELECT max(created_at) FROM __drizzle_migrations")
        .pluck()
        .get();
      if (latest && typeof installed === "number") {
        if (installed > latest.folderMillis)
          throw Error("Database is newer than this application");
        if (installed === latest.folderMillis) {
          check(db.$client);
          console.log("Database OK");
          return;
        }
      }
    }
    if (existing && (upgrading || action === "backup:create")) {
      const dir = path.join(root, "backups");
      mkdirSync(dir, { recursive: true });
      const dest = path.join(
        dir,
        Date.now() + "-" + crypto.randomUUID() + ".sqlite",
      );
      await db.$client.backup(dest);
      const snapshot = new Database(dest, { readonly: true });
      try {
        if (
          snapshot.pragma("integrity_check", { simple: true }) !== "ok" ||
          snapshot.prepare("PRAGMA foreign_key_check").get()
        )
          throw Error("Invalid backup");
      } finally {
        snapshot.close();
      }
      console.log("Verified snapshot", dest);
    }
    if (upgrading) migrate(db, { migrationsFolder: "drizzle" });
    check(db.$client);
    console.log("Database OK");
  } finally {
    db.$client.close();
  }
}
