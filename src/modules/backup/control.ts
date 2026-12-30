import "server-only";
import path from "node:path";
import { lstat, mkdir, readdir } from "node:fs/promises";
import { z } from "zod";
import { verify } from "@node-rs/argon2";
import { config } from "@/core/config";
import { check, connect, database } from "@/core/database";
import { Failure } from "@/core/http";
import { operation } from "@/core/operation";
import { probe, saveState } from "@/core/recovery";
import { owner } from "../auth/repository";
import { requireSession, rateLimit } from "../auth/service";
import {
  exportBackup,
  verifyBackup,
  restoreBackup,
  backupInfo,
} from "./bundle";
import { databasePath } from "./snapshot";
import { trackBundle, prune } from "./retention";
import { logEvent } from "@/core/events";

const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create") }),
  z.strictObject({ action: z.literal("verify"), id }),
  z.strictObject({ action: z.literal("maintenance"), enabled: z.boolean() }),
  z.strictObject({
    action: z.literal("restore"),
    id,
    password: z.string().min(1).max(128),
  }),
]);
const limit = rateLimit();
async function directory(base: string, name: string) {
  const dir = path.join(base, name);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (!(await lstat(dir)).isDirectory())
    throw new Failure(409, "INVALID_STORAGE", "维护目录不可用");
  return dir;
}
export async function overview() {
  const { base, state } = config();
  const folder = await directory(base, "backups");
  const entries = await readdir(folder, { withFileTypes: true });
  const list = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !id.safeParse(entry.name).success) continue;
    try {
      const { bytes, files, createdAt, appVersion } = await backupInfo(
        path.join(folder, entry.name),
      );
      list.push({ id: entry.name, bytes, files, createdAt, appVersion });
    } catch {
      list.push({
        id: entry.name,
        bytes: 0,
        files: 0,
        createdAt: "",
        appVersion: "",
      });
    }
  }
  return {
    maintenance: state.maintenance,
    lastRestore: state.lastRestore,
    list: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}
function name(kind: string) {
  return kind + "-" + Date.now() + "-" + crypto.randomUUID().slice(0, 8);
}
function invalid() {
  return new Failure(
    422,
    "INVALID_BACKUP",
    "备份校验失败，请检查文件完整性和版本兼容性",
  );
}
async function create(folder: string, kind: string) {
  const key = name(kind),
    target = path.join(folder, key);
  try {
    await exportBackup(target);
    await verifyBackup(target);
    return key;
  } catch {
    throw new Failure(
      500,
      "BACKUP_FAILED",
      "创建或复核备份失败，请检查磁盘空间、权限及媒体库",
    );
  }
}
function prepareCandidate(
  file: string,
  user: NonNullable<ReturnType<typeof owner>>,
) {
  const db = connect(file).$client;
  try {
    db.transaction(() => {
      if (
        db
          .prepare("UPDATE users SET username=?, password_hash=? WHERE id=?")
          .run(user.username, user.passwordHash, user.id).changes !== 1
      )
        throw new Failure(409, "OWNER_MISMATCH", "备份不属于当前管理员");
      db.exec(
        "DELETE FROM sessions; UPDATE agents SET enabled=0, token_hash=NULL",
      );
    })();
    check(db);
  } finally {
    db.close();
  }
}
export async function manageBackup(token: string | undefined, input: unknown) {
  const c = command.parse(input);
  return operation("control", async () => {
    const session = requireSession(token);
    const { base, state } = config();
    if (c.action === "maintenance") {
      saveState(base, { ...state, maintenance: c.enabled });
      logEvent({
        module: "backup",
        event: c.enabled ? "maintenance_on" : "maintenance_off",
        status: 200,
      });
      return { maintenance: c.enabled };
    }
    const folder = await directory(base, "backups");
    if (c.action === "create") {
      const id = await create(folder, "manual");
      logEvent({ module: "backup", event: "created", status: 200 });
      try {
        await trackBundle(folder, id);
        return {
          id,
          removed: await prune(
            folder,
            config().options.keep,
            state.lastRestore?.source,
          ),
        };
      } catch {
        logEvent({ module: "backup", event: "cleanup_failed", status: 500 });
        return { id, warning: true };
      }
    }
    if (c.action === "restore" && !state.maintenance)
      throw new Failure(409, "MAINTENANCE_REQUIRED", "请先进入维护模式");
    const src = path.join(folder, c.id);
    try {
      if (!(await lstat(src)).isDirectory()) throw invalid();
      await verifyBackup(src);
    } catch {
      throw invalid();
    }
    if (c.action === "verify") {
      logEvent({ module: "backup", event: "verified", status: 200 });
      return { id: c.id };
    }
    limit();
    const user = owner();
    if (
      !user ||
      user.id !== session.userId ||
      !(await verify(user.passwordHash, c.password))
    )
      throw new Failure(403, "INVALID_PASSWORD", "当前管理员密码错误");
    const safety = await create(folder, "before");
    const active = crypto.randomUUID();
    const dest = path.join(await directory(base, "instances"), active);
    try {
      await restoreBackup(src, dest);
      prepareCandidate(path.join(dest, databasePath), user);
    } catch (e) {
      if (e instanceof Failure) throw e;
      throw new Failure(
        500,
        "RESTORE_FAILED",
        "恢复副本检查失败，原站仍处于维护模式",
      );
    }
    // An interrupted probe leaves the original site selected in maintenance.
    const next = {
      active,
      maintenance: true,
      lastRestore: { source: c.id, safety, time: Date.now() },
    };
    let phase: "connection" | "owner" | "commit" = "connection";
    try {
      probe.run(next, () => {
        check(database().$client);
        phase = "owner";
        if (owner()?.id !== user.id) throw Error("Owner check failed");
      });
      phase = "commit";
      saveState(base, { ...next, maintenance: false });
    } catch (error) {
      logEvent({
        status: 500,
        module: "recovery",
        event: "activation_failed",
        phase,
        code: (error as NodeJS.ErrnoException).code ?? "CHECK_FAILED",
      });
      check(database().$client);
      throw new Failure(
        500,
        "ROLLED_BACK",
        "切换检查失败，已恢复原站，仍处于维护模式",
      );
    }
    logEvent({ module: "backup", event: "restored", status: 200 });
    return { safety };
  });
}
