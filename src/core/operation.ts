import Database from "better-sqlite3";
import path from "node:path";
import { recoveryState } from "./recovery";

export class Unavailable extends Error {}
// A separate SQLite file coordinates async requests and CLI writers. OS locks
// disappear on process exit, including after a failed or interrupted restore.
export async function operation<T>(
  mode: "site" | "session" | "control",
  work: () => Promise<T>,
) {
  const base = path.resolve(process.env.DATA_DIR!);
  const guard = new Database(path.join(base, ".inknest-lock.sqlite"), {
    timeout: 0,
  });
  try {
    try {
      guard.exec(
        mode === "control"
          ? "BEGIN EXCLUSIVE"
          : "BEGIN; SELECT count(*) FROM sqlite_schema",
      );
    } catch (error) {
      if ((error as { code?: string }).code === "SQLITE_BUSY")
        throw new Unavailable("正在处理其他操作，请稍后重试");
      throw error;
    }
    if (mode === "site" && recoveryState(base).maintenance)
      throw new Unavailable("站点正在维护，请稍后重试");
    return await work();
  } finally {
    guard.close();
  }
}
