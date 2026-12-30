import { lstatSync, readFileSync, renameSync, appendFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
const eventSchema = z.object({
  time: z.int().nonnegative(),
  module: z.enum([
    "content",
    "auth",
    "system",
    "agent",
    "analytics",
    "backup",
    "scheduler",
    "settings",
    "recovery",
  ]),
  event: z.enum([
    "request",
    "started",
    "published",
    "failure",
    "activation_failed",
    "settings_saved",
    "created",
    "verified",
    "maintenance_on",
    "maintenance_off",
    "restored",
    "pruned",
    "cleanup_failed",
  ]),
  status: z.int().min(100).max(599),
  method: z
    .enum(["GET", "POST", "PATCH", "DELETE", "PUT", "HEAD", "OPTIONS"])
    .optional(),
  requestId: z.uuid().optional(),
  count: z.int().nonnegative().optional(),
  phase: z.enum(["connection", "owner", "commit"]).optional(),
  code: z
    .enum([
      "EACCES",
      "EPERM",
      "EBUSY",
      "ENOENT",
      "ENOSPC",
      "SQLITE_BUSY",
      "SQLITE_FULL",
      "SQLITE_CORRUPT",
      "SQLITE_IOERR",
      "CHECK_FAILED",
    ])
    .catch("CHECK_FAILED")
    .optional(),
});
export type EventRecord = z.output<typeof eventSchema>;
function file() {
  return path.join(process.env.DATA_DIR!, ".inknest-events.jsonl");
}
const limit = 512 * 1024;
export function logEvent(
  input: Omit<EventRecord, "time" | "code" | "method"> & {
    code?: string;
    method?: string;
  },
) {
  try {
    const row = eventSchema.parse({ ...input, time: Date.now() });
    const line = JSON.stringify(row);
    if (row.status >= 500) console.error(line);
    else console.log(line);
    const dest = file(),
      s = lstatSync(dest, { throwIfNoEntry: false });
    if (s && !s.isFile()) return;
    if (s && s.size >= limit) renameSync(dest, dest + ".1");
    appendFileSync(dest, line + "\n", { mode: 0o600 });
  } catch {
    /* Logging must not interrupt requests. */
  }
}
export function recentEvents() {
  const result: EventRecord[] = [];
  for (const filename of [file(), file() + ".1"]) {
    const s = lstatSync(filename, { throwIfNoEntry: false });
    if (!s?.isFile() || s.size > limit + 4096) continue;
    for (const line of readFileSync(filename, "utf8")
      .trim()
      .split("\n")
      .reverse()) {
      try {
        result.push(eventSchema.parse(JSON.parse(line)));
      } catch {
        continue;
      }
      if (result.length >= 200) return result;
    }
  }
  return result;
}
