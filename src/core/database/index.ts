import "server-only";
import { registerKnowledge } from "@/modules/knowledge/text";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { config } from "../config";
import { recoveryState } from "../recovery";
export function connect(file: string, create = false) {
  const sqlite = new Database(file, { fileMustExist: !create });
  registerKnowledge(sqlite);
  sqlite.pragma("foreign_keys=ON");
  sqlite.pragma("journal_mode=WAL");
  return drizzle(sqlite);
}
let instance: ReturnType<typeof connect> | undefined;
let generation: string | null;
export function database() {
  const active = recoveryState().active;
  if (!instance || !instance.$client.open || generation !== active) {
    const next = connect(config().file);
    instance?.$client.close();
    instance = next;
    generation = active;
  }
  return instance;
}
export function check(sqlite: Database.Database) {
  if (
    sqlite.pragma("integrity_check", { simple: true }) !== "ok" ||
    sqlite.prepare("PRAGMA foreign_key_check").get()
  )
    throw Error("SQLite integrity failure");
  for (const name of [
    "users",
    "sessions",
    "posts",
    "public_ids",
    "post_categories",
    "post_tags",
    "categories",
    "tags",
    "post_revisions",
    "media",
    "media_variants",
    "media_references",
    "migration_runs",
    "migration_mappings",
    "migration_changes",
    "imported_files",
    "analytics_events",
    "analytics_settings",
    "series",
    "series_chapters",
    "__drizzle_migrations",
  ])
    sqlite.prepare("SELECT 1 FROM " + name + " LIMIT 1").get();
}
