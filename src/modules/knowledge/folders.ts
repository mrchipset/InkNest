import "server-only";
import { create } from "../content/service";
import { blocks } from "../editor/blocks";
import { database } from "@/core/database";
import { Failure } from "@/core/http";
import { missing } from "../content/repository";
import { z } from "zod";
export type Folder = { id: string; parentId: string | null; name: string };
const db = () => database().$client;
function folders() {
  return db()
    .prepare(
      "SELECT id,name,parent_id AS parentId FROM note_folders ORDER BY name",
    )
    .all() as Folder[];
}
export function tree() {
  return {
    folders: folders(),
    notes: db()
      .prepare(
        "SELECT id,title,public_id AS publicId,folder_id AS parentId FROM posts LEFT JOIN note_locations ON posts.id=post_id WHERE type='note' AND deleted_at IS NULL ORDER BY title",
      )
      .all() as {
      id: string;
      title: string;
      publicId: number;
      parentId: string | null;
    }[],
  };
}
const name = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^/\\\x00-\x1f]+$/)
  .refine((v) => v !== "." && v !== "..");
const folder = z.uuid().nullable();
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), parentId: folder, name }),
  z.strictObject({ action: z.literal("rename"), id: z.uuid(), name }),
  z.strictObject({ action: z.literal("move"), id: z.uuid(), parentId: folder }),
  z.strictObject({
    action: z.literal("place"),
    id: z.uuid(),
    parentId: folder,
  }),
  z.strictObject({ action: z.literal("remove"), id: z.uuid() }),
]);
function invalid(reason: string): never {
  throw new Failure(422, "INVALID_FOLDER", reason);
}
export function organize(raw: unknown) {
  const c = command.parse(raw);
  return db()
    .transaction(() => {
      const all = folders();
      const byId = new Map(all.map((f) => [f.id, f]));
      if ("parentId" in c && c.parentId && !byId.has(c.parentId))
        throw missing();
      if (c.action === "place") {
        if (
          !db()
            .prepare(
              "SELECT 1 FROM posts WHERE id=? AND type='note' AND deleted_at IS NULL",
            )
            .get(c.id)
        )
          throw missing();
        if (c.parentId)
          db()
            .prepare(
              "INSERT INTO note_locations VALUES(?,?) ON CONFLICT(post_id) DO UPDATE SET folder_id=excluded.folder_id",
            )
            .run(c.id, c.parentId);
        else
          db().prepare("DELETE FROM note_locations WHERE post_id=?").run(c.id);
        return { id: c.id };
      }
      if (c.action !== "create" && !byId.has(c.id)) throw missing();
      if (c.action === "remove") {
        if (
          all.some((f) => f.parentId === c.id) ||
          db()
            .prepare(
              "SELECT 1 FROM note_locations n JOIN posts p ON p.id=n.post_id WHERE folder_id=? AND deleted_at IS NULL",
            )
            .get(c.id)
        )
          invalid("请先移出子目录和笔记");
        db().prepare("DELETE FROM note_folders WHERE id=?").run(c.id);
        return { id: c.id };
      }
      const id = c.action === "create" ? crypto.randomUUID() : c.id;
      const parentId =
        c.action === "rename" ? byId.get(id)!.parentId : c.parentId;
      const title = c.action === "move" ? byId.get(id)!.name : c.name;
      if (
        all.some(
          (f) => f.id !== id && f.name === title && f.parentId === parentId,
        )
      )
        invalid("已有同名目录");
      byId.set(id, { id, parentId, name: title });
      for (const f of byId.values()) {
        let p = f.parentId,
          depth = 1;
        while (p) {
          if (p === f.id || ++depth > 32)
            invalid("不能循环嵌套，目录最多 32 层");
          p = byId.get(p)!.parentId;
        }
      }
      db()
        .prepare(
          "INSERT INTO note_folders(id,parent_id,name) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,parent_id=excluded.parent_id",
        )
        .run(id, parentId, title);
      return { id };
    })
    .immediate();
}
export function importNote(author: string, raw: unknown) {
  const input = z
    .strictObject({
      title: z.string().trim().min(1).max(200),
      path: z.array(name).max(32),
      contentJson: blocks,
    })
    .parse(raw);
  return db()
    .transaction(() => {
      let parentId: string | null = null;
      for (const name of input.path) {
        const found = folders().find(
          (f) => f.parentId === parentId && f.name === name,
        );
        parentId =
          found?.id ?? organize({ action: "create", name, parentId }).id;
      }
      if (
        db()
          .prepare(
            "SELECT 1 FROM posts p LEFT JOIN note_locations l ON l.post_id=p.id WHERE p.type='note' AND deleted_at IS NULL AND l.folder_id IS ? AND ink_key(title)=ink_key(?)",
          )
          .get(parentId, input.title)
      )
        invalid("同目录已存在同名笔记");
      const note = create(author, {
        title: input.title,
        type: "note",
        visibility: "private",
        contentSchemaVersion: 2,
        contentJson: input.contentJson,
      });
      if (parentId) organize({ action: "place", id: note.id, parentId });
      return { id: note.id, publicId: note.publicId };
    })
    .immediate();
}
