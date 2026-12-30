import "server-only";
import path from "node:path";
import { lstat, readdir, statfs } from "node:fs/promises";
import { check, database } from "@/core/database";
import { config } from "@/core/config";
import metadata from "../../../package.json";
import { managedIds } from "../backup/retention";
import { recentEvents } from "@/core/events";
import { interval } from "./scheduler";

async function size(file: string): Promise<number> {
  const s = await lstat(file).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!s) return 0;
  if (s.isFile()) return s.size;
  if (!s.isDirectory()) throw Error("Unsupported entry");
  let bytes = 0;
  for (const name of await readdir(file))
    bytes += await size(path.join(file, name));
  return bytes;
}
async function optionalSize(file: string) {
  try {
    return await size(file);
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "ENOENT" ? 0 : null;
  }
}
async function volume(root: string) {
  try {
    const stats = await statfs(root);
    const free = stats.bavail * stats.bsize,
      total = stats.blocks * stats.bsize;
    return {
      free,
      total,
      low: free < 512 * 1024 * 1024 || free < total * 0.05,
    };
  } catch {
    return null;
  }
}
export async function diagnostics() {
  const { file, base, root, state, SITE_TIMEZONE, MAX_UPLOAD_BYTES, options } =
    config();
  const folder = path.join(base, "backups");
  let databaseOK = false,
    scheduled = 0,
    next: number | null = null,
    version: number | null = null;
  try {
    const db = database().$client;
    check(db);
    const queue = db
      .prepare(
        "SELECT count(*) AS n,min(scheduled_at) AS due FROM posts WHERE status='scheduled' AND type IN ('post','page') AND deleted_at IS NULL",
      )
      .get() as { n: number; due: number | null };
    scheduled = queue.n;
    next = queue.due;
    version = db
      .prepare("SELECT max(created_at) FROM __drizzle_migrations")
      .pluck()
      .get() as number;
    databaseOK = true;
  } catch {
    /* Never return SQLite errors or paths to the client. */
  }
  const [disk, bytes, wal, uploads, backups, instances] = await Promise.all([
    volume(base),
    optionalSize(file),
    optionalSize(file + "-wal"),
    optionalSize(path.join(root, "uploads")),
    optionalSize(folder),
    optionalSize(path.join(base, "instances")),
  ]);
  let managed: number | null = null;
  try {
    if ((await lstat(folder)).isDirectory())
      managed = (await managedIds(folder)).length;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") managed = 0;
  }
  const events = recentEvents();
  return {
    time: Date.now(),
    appVersion: metadata.version,
    node: process.version,
    uptime: Math.floor(process.uptime()),
    maintenance: state.maintenance,
    timezone: SITE_TIMEZONE,
    uploadBytes: MAX_UPLOAD_BYTES,
    database: { ok: databaseOK, version, bytes, wal },
    disk,
    uploads,
    backups,
    instances,
    managed,
    keep: options.keep,
    scheduler: {
      interval,
      scheduled,
      next,
      lastPublished: events.find((e) => e.event === "published")?.time ?? null,
    },
    errors: events.filter((e) => e.status >= 500).length,
  };
}
