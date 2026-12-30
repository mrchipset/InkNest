import "server-only";
import path from "node:path";
import {
  lstat,
  readFile,
  writeFile,
  readdir,
  rm,
  unlink,
} from "node:fs/promises";
import { createHash } from "node:crypto";
import { verifyBackup } from "./bundle";
import { logEvent } from "@/core/events";
const managed = /^manual-\d{13}-[0-9a-f]{8}$/;
const marker = (folder: string, id: string) =>
  path.join(folder, "." + id + ".managed");
async function fingerprint(folder: string, id: string) {
  const file = path.join(folder, id, "manifest.json");
  if (!(await lstat(file)).isFile()) throw Error("Missing manifest");
  return createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
}
export async function trackBundle(folder: string, id: string) {
  if (!managed.test(id)) throw Error("Invalid managed ID");
  await writeFile(marker(folder, id), await fingerprint(folder, id), {
    flag: "wx",
    mode: 0o600,
  });
}
export async function managedIds(folder: string) {
  const ids: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const id = entry.name;
    if (!entry.isDirectory() || !managed.test(id)) continue;
    try {
      const stamp = marker(folder, id);
      if (
        (await lstat(stamp)).isFile() &&
        (await readFile(stamp, "utf8")) === (await fingerprint(folder, id))
      )
        ids.push(id);
    } catch {
      /* Missing or changed metadata is never eligible for deletion. */
    }
  }
  return ids.sort().reverse();
}
export async function prune(
  folder: string,
  keep: number,
  protectedId?: string,
) {
  if (!Number.isSafeInteger(keep) || keep < 2) return 0;
  const ids = await managedIds(folder);
  if (ids.length <= keep) return 0;
  const candidates = ids.slice(keep).filter((id) => id !== protectedId);
  if (!candidates.length) return 0;
  // Verify survivors and candidates first. The exclusive operation lock is held by the caller.
  for (const id of ids) await verifyBackup(path.join(folder, id));
  for (const id of candidates) {
    const target = path.join(folder, id);
    if (
      !(await lstat(target)).isDirectory() ||
      (await fingerprint(folder, id)) !==
        (await readFile(marker(folder, id), "utf8"))
    )
      throw Error("Backup changed");
    await rm(target, { recursive: true });
    await unlink(marker(folder, id));
  }
  logEvent({
    module: "backup",
    event: "pruned",
    status: 200,
    count: candidates.length,
  });
  return candidates.length;
}
