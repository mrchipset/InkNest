import { it, expect, beforeAll, afterAll } from "vitest";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
  existsSync,
  readdirSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import Database from "better-sqlite3";
import { inspectSnapshot } from "@/modules/backup/snapshot";
import path from "node:path";
import sharp from "sharp";
import { database, connect, check } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users, posts } from "@/core/database/schema";
import { create } from "@/modules/content/service";
import { upload } from "@/modules/media/service";
import { siteSettings, saveSite } from "@/modules/themes/site";
import {
  exportBackup,
  restoreBackup,
  verifyBackup,
} from "@/modules/backup/bundle";
const root = mkdtempSync(path.join(tmpdir(), "inknest-backups-"));
const source = path.join(root, "source");
const author = crypto.randomUUID();
let image: string;
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "c".repeat(64),
    DATA_DIR: source,
    DATABASE_URL: "file:" + path.join(source, "custom.sqlite"),
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: author,
      username: "tester",
      displayName: "Owner",
      passwordHash: "fixture",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
  create(author, { title: "Draft retained" });
  const bytes = await sharp({
    create: { width: 20, height: 16, channels: 3, background: "#157761" },
  })
    .png()
    .toBuffer();
  const pic = await upload(
    new File([new Uint8Array(bytes)], "demo.png", { type: "image/png" }),
  );
  image = pic.id;
  await saveSite({ ...siteSettings(), logo: pic.url });
  for (const dir of ["themes", "plugins", "backups"]) {
    mkdirSync(path.join(source, dir));
    writeFileSync(path.join(source, dir, "data.txt"), dir);
  }
  writeFileSync(path.join(source, ".env"), "excluded");
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
it("exports live WAL data, original media, derivatives and runtime assets to an independent site", async () => {
  const bundle = path.join(root, "export"),
    dest = path.join(root, "clean");
  const info = await exportBackup(bundle);
  expect(await verifyBackup(bundle)).toEqual(info);
  expect(info.files).toBe(7);
  expect(readdirSync(bundle).sort()).toEqual([
    "database",
    "manifest.json",
    "plugins",
    "site.json",
    "themes",
    "uploads",
  ]);
  expect(readdirSync(path.join(bundle, "database"))).toEqual(["cms.sqlite"]);
  create(author, { title: "Changed after snapshot" });
  await restoreBackup(bundle, dest);
  const db = connect(path.join(dest, "database/cms.sqlite"));
  try {
    check(db.$client);
    expect(db.select({ title: posts.title }).from(posts).all()).toEqual([
      { title: "Draft retained" },
    ]);
  } finally {
    db.$client.close();
  }
  for (const key of [
    "site.json",
    "themes/data.txt",
    "plugins/data.txt",
    ...["original", "display", "thumb"].map(
      (name) => "uploads/" + image + "/" + name,
    ),
  ]) {
    expect(readFileSync(path.join(dest, key))).toEqual(
      readFileSync(path.join(source, key)),
    );
  }
  expect(existsSync(path.join(dest, "manifest.json"))).toBe(false);
  await expect(restoreBackup(bundle, dest)).rejects.toThrow(/exists/);
  await expect(restoreBackup(bundle, source)).rejects.toThrow(/exists/);
  await expect(exportBackup(bundle)).rejects.toThrow(/exists/);
  await expect(
    exportBackup(path.join(source, "themes", "backup")),
  ).rejects.toThrow(/Unsafe/);
});
it("rejects tampering, missing files, extra files and incompatible schemas before promotion", async () => {
  const dir = path.join(root, "damaged"),
    dest = path.join(root, "rejected");
  await exportBackup(dir);
  const meta = path.join(dir, "manifest.json");
  const original = readFileSync(meta, "utf8");
  const m = JSON.parse(original);
  writeFileSync(meta, JSON.stringify({ ...m, schema: 1 }));
  await expect(verifyBackup(dir)).rejects.toThrow(/schema/);
  writeFileSync(meta, original);
  const extra = path.join(dir, "database/cms.sqlite-wal");
  writeFileSync(extra, "unexpected");
  await expect(restoreBackup(dir, dest)).rejects.toThrow(/Unexpected/);
  rmSync(extra);
  const file = path.join(dir, "uploads", image, "thumb");
  writeFileSync(file, "broken");
  await expect(verifyBackup(dir)).rejects.toThrow(/Checksum/);
  await expect(restoreBackup(dir, dest)).rejects.toThrow(/Checksum/);
  rmSync(file);
  await expect(restoreBackup(dir, dest)).rejects.toThrow(/list mismatch/);
  m.files = m.files.filter((f: { path: string }) => !f.path.endsWith("/thumb"));
  writeFileSync(meta, JSON.stringify(m));
  await expect(restoreBackup(dir, dest)).rejects.toThrow(/Missing or damaged/);
  expect(existsSync(dest)).toBe(false);
  expect(readdirSync(root).some((n) => n.startsWith(".inknest-stage-"))).toBe(
    false,
  );
});
it("checks the stored migration history even when the last timestamp is unchanged", async () => {
  const dir = path.join(root, "wrong-history");
  await exportBackup(dir);
  const file = path.join(dir, "database/cms.sqlite");
  const db = new Database(file);
  try {
    db.exec(
      "UPDATE __drizzle_migrations SET hash='incompatible' WHERE created_at=(SELECT min(created_at) FROM __drizzle_migrations)",
    );
  } finally {
    db.close();
  }
  expect(() => inspectSnapshot(file)).toThrow(/Incompatible/);
});
it("refuses symlinked trees and missing source uploads without publishing a partial backup", async () => {
  const link = path.join(source, "plugins", "link"),
    dir = path.join(root, "failed");
  symlinkSync(path.join(source, "backups"), link, "junction");
  await expect(exportBackup(dir)).rejects.toThrow(/symbolic link/);
  rmSync(link);
  const original = path.join(source, "uploads", image, "original");
  const bytes = readFileSync(original);
  try {
    rmSync(original);
    await expect(exportBackup(dir)).rejects.toThrow();
    expect(existsSync(dir)).toBe(false);
  } finally {
    writeFileSync(original, bytes);
  }
});
