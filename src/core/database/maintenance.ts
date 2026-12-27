import { mkdirSync, existsSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { check, connect } from "./index";
import { config } from "../config";

export async function maintain(action: string) {
  const { file, root } = config();
  const existing = existsSync(file);
  const upgrading = action === "db:migrate";
  if (upgrading) mkdirSync(path.dirname(file), { recursive: true });
  const db = connect(file, upgrading);
  try {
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
