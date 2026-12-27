import { organize, tree, importNote } from "@/modules/knowledge/folders";
import { expect, it, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users } from "@/core/database/schema";
import { create, modify, adminPost } from "@/modules/content/service";
import { catalog, search } from "@/modules/content/catalog";
import {
  auditNotes,
  globalGraph,
  connections,
  lookup,
  graph,
  unresolved,
  reindex,
  wikiTargets,
} from "@/modules/knowledge/service";
import { changeCollection, collection } from "@/modules/knowledge/collections";
import { publicHits } from "@/modules/knowledge/search";
import { references } from "@/modules/knowledge/text";
const root = mkdtempSync(path.join(tmpdir(), "knowledge-"));
const author = crypto.randomUUID();
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "d".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: author,
      username: "tester",
      displayName: "Test",
      passwordHash: "fixture",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
const note = (title: string, body = "") =>
  create(author, {
    title,
    type: "note",
    contentJson: [{ type: "paragraph", content: body }],
  });
it("parses nested links across styles, ignoring code, escapes and explicit URLs", () => {
  expect(
    references([
      { type: "codeBlock", content: "[[skip]]" },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "[[no]]", styles: { code: true } },
          { type: "text", text: "[[A", styles: { bold: true } },
          { type: "text", text: "bc|caption]]", styles: {} },
        ],
        children: [
          { type: "paragraph", content: "[[abc]] \\[[ignored]] [[二]]" },
        ],
      },
    ]),
  ).toEqual([
    { key: "abc", label: "Abc" },
    { key: "二", label: "二" },
  ]);
});
it("resolves both directions after edits, ambiguity, renames, trash and restoration", () => {
  const a = note("笔记 A", "[[笔记 B|别名]] [[missing]]");
  expect(unresolved()).toHaveLength(2);
  const b = note("笔记 B", "[[笔记 A]]");
  expect(connections(b.id).backlinks.map((p) => p.id)).toEqual([a.id]);
  expect(globalGraph().edges).toContainEqual({ source: a.id, target: b.id });
  expect(graph(a.id, 3).nodes).toHaveLength(2);
  expect(() => graph(a.id, 4)).toThrow();
  const duplicate = note("笔记 B");
  expect(connections(a.id).links.find((l) => l.ambiguous)?.id).toBeNull();
  modify(duplicate.id, "delete", { version: 1 });
  modify(a.id, "edit", {
    version: 1,
    contentJson: [{ type: "paragraph", content: "[[#" + b.publicId + "]]" }],
  });
  modify(b.id, "edit", { version: 1, title: "Renamed" });
  expect(connections(a.id).links[0].title).toBe("Renamed");
  modify(b.id, "delete", { version: 2 });
  expect(connections(a.id).links[0].id).toBeNull();
  modify(b.id, "restore", { version: 3 });
  expect(connections(a.id).links[0].id).toBe(b.id);
  modify(a.id, "edit", { version: 2, contentJson: [] });
  expect(connections(b.id).backlinks).toHaveLength(0);
});
it("isolates FTS by visibility, supports short Chinese searches and literal quotes", () => {
  const p = create(author, {
    title: "Example",
    visibility: "public",
    contentJson: [{ type: "paragraph", content: '单独检索 "test"' }],
  });
  note("secret", "单独检索");
  expect(lookup({ q: "单独检索" }).total).toBe(2);
  expect(lookup({ q: "单独" }).total).toBe(2);
  expect(lookup({ q: '"test"' }).total).toBe(1);
  expect(publicHits("单独检索").size).toBe(0);
  modify(p.id, "publish", { version: 1 });
  expect(search(catalog().rows, "单独").map((e) => e.id)).toEqual([p.id]);
  expect(publicHits("单独检索").size).toBe(1);
  modify(p.id, "edit", { version: 2, visibility: "unlisted" });
  expect(publicHits("单独检索").size).toBe(0);
  reindex();
  expect(publicHits("单独").size).toBe(0);
  expect(lookup({ q: "单独" }).total).toBe(2);
});
it("preserves member order and rejects public collections", () => {
  const c = changeCollection("POST", undefined, undefined, {
    title: "Books",
    slug: "books",
    description: "",
    isPublic: false,
  }) as { id: string };
  const a = note("Personal");
  const b = create(author, { title: "Open", visibility: "public" });
  modify(b.id, "publish", { version: 1 });
  changeCollection("PUT", c.id, "posts", { postIds: [b.id, a.id] });
  expect(collection(c.id).entries.map((e) => e.id)).toEqual([b.id, a.id]);
  expect(() =>
    changeCollection("PATCH", c.id, undefined, {
      title: "Books",
      slug: "books",
      description: "",
      isPublic: true,
    }),
  ).toThrow();
  expect(() =>
    changeCollection("PUT", c.id, "posts", { postIds: [crypto.randomUUID()] }),
  ).toThrow();
  expect(collection(c.id).entries).toHaveLength(2);
  changeCollection("DELETE", c.id);
  expect(() => collection(c.id)).toThrow();
});
it("only turns a public reference into a link while the target is public", () => {
  const a = note("source-note", "[[guide|阅读]]");
  const b = create(author, {
    title: "目标",
    slug: "guide",
    visibility: "private",
  });
  modify(b.id, "publish", { version: 1 });
  expect(wikiTargets(a.id, true).get("guide")).toBe("/admin/posts/" + b.id);
  expect(wikiTargets(a.id, false).size).toBe(0);
  modify(b.id, "edit", { visibility: "public", version: 2 });
  expect(wikiTargets(a.id, false).get("guide")).toBe(
    "/archives/" + b.publicId + "/",
  );
  modify(b.id, "edit", { visibility: "unlisted", version: 3 });
  expect(wikiTargets(a.id, false).size).toBe(0);
});
it("bounds graph fanout and handles ordinary search without filters", () => {
  const center = note("central");
  for (let n = 0; n < 34; n++) note("child" + n, "[[central]]");
  const result = graph(center.id, 3);
  expect(result.truncated).toBe(true);
  expect(result.nodes).toHaveLength(32);
  expect(result.edges).toHaveLength(31);
  expect(lookup({}).rows).toHaveLength(20);
  expect(lookup({ type: "note", page: 2 }).rows.length).toBeGreaterThan(0);
});
it("renames references atomically in notes alone and keeps explicit aliases", () => {
  const n = note("Old title");
  const ref = note("ref", "[[Old title]] [[Old title|custom]]");
  const post = create(author, {
    title: "article",
    contentJson: [{ type: "paragraph", content: "[[Old title]]" }],
  });
  modify(n.id, "edit", { version: 1, title: "New title" });
  expect(adminPost(ref.id).contentJson[0].content).toBe(
    "[[#" + n.publicId + "|New title]] [[#" + n.publicId + "|custom]]",
  );
  expect(adminPost(post.id).version).toBe(1);
  expect(() =>
    modify(ref.id, "edit", { version: 1, title: "stale" }),
  ).toThrow();
  expect(connections(ref.id).links[0].id).toBe(n.id);
});
it("moves notes and rejects cycles, duplicate paths and non-empty deletion", () => {
  const a = organize({ action: "create", name: "A", parentId: null }).id;
  const b = organize({ action: "create", name: "B", parentId: a }).id;
  expect(() => organize({ action: "move", id: a, parentId: b })).toThrow();
  expect(() =>
    organize({ action: "create", name: "A", parentId: null }),
  ).toThrow();
  const n = note("folder test");
  organize({ action: "place", id: n.id, parentId: b });
  expect(tree().notes.find((p) => p.id === n.id)?.parentId).toBe(b);
  expect(() => organize({ action: "remove", id: b })).toThrow();
  organize({ action: "place", id: n.id, parentId: null });
  organize({ action: "remove", id: b });
});
it("reports self-only and dangling notes until another note connects", () => {
  const n = note("only-self", "[[only-self]] [[not-yet]]");
  expect(auditNotes().isolated.some((p) => p.id === n.id)).toBe(true);
  expect(auditNotes().broken.some((p) => p.id === n.id)).toBe(true);
  note("not-yet");
  expect(auditNotes().isolated.some((p) => p.id === n.id)).toBe(false);
});
it("imports only private notes without replacing existing files", () => {
  const file = { title: "Imported", path: ["Vault", "books"], contentJson: [] };
  const n = importNote(author, file);
  expect(adminPost(n.id)).toMatchObject({
    type: "note",
    visibility: "private",
    status: "draft",
  });
  expect(() => importNote(author, file)).toThrow(/同名/);
  expect(() => importNote(author, { ...file, path: [".."] })).toThrow();
  expect(() => importNote(author, { ...file, visibility: "public" })).toThrow();
});
it("enforces note privacy even when a writer bypasses the service", () => {
  const n = note("cannot publish");
  const db = database().$client;
  for (const change of [
    "status='published'",
    "visibility='unlisted'",
    "type='post'",
    "scheduled_at=1",
  ]) {
    expect(() =>
      db.prepare("UPDATE posts SET " + change + " WHERE id=?").run(n.id),
    ).toThrow(/Private notes/);
  }
  expect(adminPost(n.id)).toMatchObject({
    status: "draft",
    visibility: "private",
    type: "note",
    version: 1,
  });
});
it("rolls back all backlink updates if a note was concurrently edited", () => {
  const n = note("Concurrent note");
  const a = note("Reference", "[[Concurrent note]]");
  modify(n.id, "edit", { version: 1, excerpt: "Another edit" });
  expect(() =>
    modify(n.id, "edit", { version: 1, title: "Lost change" }),
  ).toThrow();
  expect(adminPost(a.id).version).toBe(1);
  expect(adminPost(a.id).contentJson[0].content).toBe("[[Concurrent note]]");
});
