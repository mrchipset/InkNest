import { randomUUID } from "node:crypto";
import { statSync, readFileSync } from "node:fs";
import path from "node:path";
import { config } from "@/core/config";
import { eq } from "drizzle-orm";
import { media, variants, importedFiles } from "@/core/database/schema";
import { mediaURL } from "../editor/blocks";
import { decode } from "../media/service";
import { inside } from "./typecho";
import { hash, type Plan } from "./plan";

const mime = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
]);
export async function attachments(plan: Plan) {
  const files = new Map<string, string>();
  const existing = plan.db.select().from(media).all();
  const { root, MAX_UPLOAD_BYTES } = config();
  let pending = 0;
  for (const a of plan.source.attachments) {
    const rel = a.path.replace(/^\/?(?:usr\/)?uploads\//, "");
    if (
      !rel ||
      rel === a.path ||
      /[\\:]/.test(rel) ||
      rel.split("/").includes("..")
    )
      throw Error("Invalid upload path: " + a.cid);
    const location = inside(plan.source.uploads, rel);
    const stat = statSync(location);
    if (!stat.isFile() || stat.size > MAX_UPLOAD_BYTES)
      throw Error("Invalid attachment size: " + a.cid);
    const bytes = readFileSync(location),
      checksum = hash(bytes);
    const ext = path.extname(rel).toLowerCase();
    const name = path.basename(rel);
    const src = { ...a, checksum };
    const key = "/usr/uploads/" + rel;
    if (ext === ".zip") {
      if (bytes.readUInt32LE(0) !== 0x04034b50)
        throw Error("Invalid archive: " + a.cid);
      const id = plan.previous("file", a.cid)?.targetId ?? randomUUID();
      pending += bytes.length;
      plan.add("file", a.cid, id, src, (db) =>
        db.insert(importedFiles).values({ id, name, checksum, bytes }).run(),
      );
      files.set(key, "/downloads/" + id);
    } else {
      const type = mime.get(ext);
      if (!type) throw Error("Unsupported attachment: " + a.cid);
      const prev = plan.previous("image", a.cid);
      const matches = existing.filter((m) => m.checksum === checksum);
      const match = prev
        ? existing.find((m) => m.id === prev.targetId)
        : (matches.find((m) => m.originalName === name) ?? matches[0]);
      const id = prev?.targetId ?? match?.id ?? randomUUID();
      if (match) {
        const dir = inside(root, "uploads/" + id);
        const sizes = plan.db
          .select()
          .from(variants)
          .where(eq(variants.mediaId, id))
          .all();
        if (
          hash(readFileSync(inside(dir, "original"))) !== checksum ||
          !["display", "thumb"].every((k) =>
            sizes.some(
              (s) =>
                s.name === k &&
                s.storageKey === id + "/" + k &&
                statSync(inside(dir, k)).size === s.sizeBytes,
            ),
          )
        )
          plan.errors.push("Damaged media: " + a.cid);
        plan.add("image", a.cid, id, src, () => {}, false);
      } else {
        const info = await decode(bytes, type, true);
        const [display, thumb] = info.outputs;
        pending += bytes.length + display.data.length + thumb.data.length;
        plan.images.set(id, {
          original: bytes,
          display: display.data,
          thumb: thumb.data,
        });
        plan.add("image", a.cid, id, src, (db) => {
          db.insert(media)
            .values({
              id,
              originalName: name,
              storageKey: id + "/original",
              sizeBytes: bytes.length,
              mimeType: type,
              checksum,
              width: info.width,
              height: info.height,
              createdAt: Date.now(),
            })
            .run();
          db.insert(variants)
            .values(
              info.outputs.map((o) => ({
                id: randomUUID(),
                mediaId: id,
                name: o.name,
                mimeType: "image/webp",
                storageKey: id + "/" + o.name,
                width: o.width,
                height: o.height,
                sizeBytes: o.data.length,
              })),
            )
            .run();
        });
      }
      files.set(key, mediaURL(id));
    }
    if (pending > 256 * 1024 * 1024)
      throw Error("Pending media exceed 256 MiB");
  }
  return files;
}
