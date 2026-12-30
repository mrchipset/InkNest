import { execFileSync } from "node:child_process";
import { it, expect, afterAll, beforeAll } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { maintain } from "@/core/database/maintenance";
import { database } from "@/core/database";
import {
  users,
  posts,
  media,
  migrationRuns,
  postCategories,
  importedFiles,
} from "@/core/database/schema";
import { run } from "@/modules/migration/service";
import { options } from "@/modules/migration/model";
import { legacyTarget, publicDownload } from "@/modules/content/repository";
import { create, readPublic } from "@/modules/content/service";
import { hash } from "@/modules/migration/plan";
const root = mkdtempSync(path.join(tmpdir(), "inknest-test-"));
const source = path.join(root, "source"),
  file = path.join(source, "typecho.sqlite"),
  author = crypto.randomUUID();
const act = (extra: Record<string, unknown> = {}) =>
  run(options.parse({ source, action: "import", ...extra }));
const rollback = (id: unknown, dry = false) =>
  run(options.parse({ run: id, action: "rollback", "dry-run": dry }));
function edit(sql: string) {
  const src = new Database(file);
  try {
    src.exec(sql);
  } finally {
    src.close();
  }
}
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "f".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "db.sqlite"),
  });
  await maintain("db:migrate");
  const db = database();
  db.insert(users)
    .values({
      id: author,
      username: "owner",
      displayName: "Owner",
      passwordHash: "fixture",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
  create(author, { title: "Existing" });
  mkdirSync(path.join(source, "uploads"), { recursive: true });
  await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#123456" },
  })
    .png()
    .toFile(path.join(source, "uploads", "a.png"));
  writeFileSync(
    path.join(source, "uploads", "a.zip"),
    Buffer.from([80, 75, 3, 4, 5]),
  );
  edit(`create table x_options(name text,value text,user integer default 0);
 insert into x_options(name,value)values('siteUrl','https://old.example.org'),('rewrite','1');
 create table x_contents(cid integer primary key,type text,title text,slug text,text text,created integer default 100,modified integer default 105,authorId integer default 88,status text default 'publish',password text);
 insert into x_contents(cid,type,title,slug,text,password)values
 (1,'post','Hello','hello','<!--markdown-->![picture](/usr/uploads/a.png) [Download](/usr/uploads/a.zip) [Page](/about.html)',null),
 (2,'page','About','about','<p>Hello</p>',null),
 (3,'post','Protected','private','secret','password'),
 (4,'attachment','a','a','s:4:"path";s:18:"/usr/uploads/a.png";',null),
 (5,'attachment','zip','b','s:4:"path";s:18:"/usr/uploads/a.zip";',null);
 create table x_metas(mid integer,type text,name text,slug text,parent integer);
 insert into x_metas values(10,'category','Child','child',11),(11,'category','Root','root',0);
 create table x_relationships(cid integer,mid integer);
 insert into x_relationships values(1,10);`);
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
it("rehearses migration and recovery without using the configured site", () => {
  const before = hash(readFileSync(file));
  const output = execFileSync(
    process.execPath,
    [
      "--import",
      "tsx",
      "--conditions=react-server",
      "scripts/rehearse.ts",
      source,
    ],
    { encoding: "utf8" },
  );
  expect(output).toContain("Recovered private drafts and images");
  expect(hash(readFileSync(file))).toBe(before);
  expect(database().select().from(users).all()).toHaveLength(1);
  expect(database().select().from(posts).all()).toHaveLength(1);
}, 60000);
it("plans, imports, promotes and rolls back a collision without touching the original site", async () => {
  const db = database(),
    initial = hash(readFileSync(file));
  const preview = await act({ "dry-run": true });
  expect(preview.changes).toBe(7);
  expect(existsSync(path.join(root, "uploads"))).toBe(false);
  expect(db.select().from(migrationRuns).all()).toHaveLength(0);
  const report = await act();
  expect(report.errors).toEqual([]);
  expect(hash(readFileSync(file))).toBe(initial);
  const imported = db
    .select()
    .from(posts)
    .where(eq(posts.title, "Hello"))
    .get()!;
  expect(imported).toMatchObject({
    status: "draft",
    visibility: "private",
    publicId: 4,
    createdAt: 100000,
    updatedAt: 105000,
  });
  expect(db.select().from(postCategories).all()).toHaveLength(1);
  expect(JSON.stringify(imported.contentJson)).toContain("/archives/2/");
  expect((await act()).changes).toBe(0);
  expect((await act({ publish: true })).errors.length).toBeGreaterThan(0);
  const upgrade = await act({ publish: true, update: true });
  expect(upgrade.errors).toEqual([]);
  expect(readPublic("3")).toBeUndefined();
  expect(readPublic("4")?.title).toBe("Hello");
  expect(legacyTarget("/about.html")).toBe(2);
  expect(legacyTarget("/archives/1/")).toBeUndefined();
  const link = "/downloads/" + db.select().from(importedFiles).get()!.id;
  expect(publicDownload(link)).toBe(true);
  expect((await act({ action: "verify" })).errors).toEqual([]);
  await rollback(upgrade.runId, true);
  expect(publicDownload(link)).toBe(true);
  await rollback(upgrade.runId);
  expect(publicDownload(link)).toBe(false);
  await rollback(report.runId);
  expect(
    db
      .select()
      .from(posts)
      .all()
      .map((p) => p.title),
  ).toEqual(["Existing"]);
  expect(db.select().from(media).all()).toHaveLength(0);
  expect(db.select().from(importedFiles).all()).toHaveLength(0);
});
it("protects locally edited rows during reimport and rollback", async () => {
  const report = await act();
  expect(report.errors).toEqual([]);
  edit("UPDATE x_contents SET title='Changed' WHERE cid=1");
  const changed = await act({ update: true });
  expect(changed.changes).toBe(1);
  database()
    .update(posts)
    .set({ title: "Local" })
    .where(eq(posts.title, "Changed"))
    .run();
  expect((await act({ update: true })).errors).toContain(
    "Target changed or missing: post:1",
  );
  await expect(rollback(changed.runId)).rejects.toThrow("Target changed");
});
it("rejects traversal outside the uploads tree", async () => {
  edit(
    `UPDATE x_contents SET text='s:4:"path";s:21:"/usr/uploads/../a.png";' WHERE cid=4`,
  );
  await expect(act({ "dry-run": true })).rejects.toThrow("Invalid upload path");
});
