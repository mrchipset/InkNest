import { siteSettings, saveSite, logoBytes } from "@/modules/themes/site";
import { GET as markdown } from "@/app/api/markdown/[id]/route";
import { it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users } from "@/core/database/schema";
import { blocks, mediaURL } from "@/modules/editor/blocks";
import * as content from "@/modules/content/service";
import * as media from "@/modules/media/service";
import * as repo from "@/modules/content/repository";

const root = mkdtempSync(path.join(tmpdir(), "media-"));
const author = crypto.randomUUID();
let bytes: Uint8Array<ArrayBuffer>;
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "b".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: author,
      username: "owner",
      displayName: "Owner",
      passwordHash: "fixture",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
  bytes = new Uint8Array(
    await sharp({
      create: { width: 2048, height: 1024, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer(),
  );
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
const picture = () =>
  media.upload(new File([bytes], "../test.png", { type: "image/png" }));
const image = (url: string) => ({ type: "image", props: { url } });
it("rejects disguised files, invalid paths, oversize requests and forged types", async () => {
  await expect(
    media.upload(new File(["<svg/>"], "file.png", { type: "image/png" })),
  ).rejects.toMatchObject({ status: 422 });
  await expect(
    media.upload(new File([bytes], "file.jpeg", { type: "image/jpeg" })),
  ).rejects.toMatchObject({ status: 422 });
  await expect(media.file("../db", "original", true)).rejects.toThrow();
  process.env.MAX_UPLOAD_BYTES = "32";
  try {
    const data = new FormData();
    data.append("file", new File([bytes], "img.png", { type: "image/png" }));
    await expect(
      media.parseUpload(
        new Request("https://example.org", { method: "POST", body: data }),
      ),
    ).rejects.toMatchObject({ status: 413 });
  } finally {
    delete process.env.MAX_UPLOAD_BYTES;
  }
});
it("creates two WebP variants and deletes unreferenced files safely", async () => {
  const p = await picture();
  expect(p.originalName).toBe("test.png");
  expect(p).not.toHaveProperty("storageKey");
  for (const [name, width] of [
    ["thumb", 360],
    ["display", 1920],
  ] as const) {
    const result = await media.file(p.id, name, true);
    expect(await sharp(result.data).metadata()).toMatchObject({
      format: "webp",
      width,
    });
  }
  await media.remove(p.id);
  expect(readdirSync(path.join(root, "uploads"))).not.toContain(p.id);
  expect(() => media.details(p.id)).toThrow();
});
it("keeps history-only references private and restores images to draft atomically", async () => {
  const p = await picture();
  const doc = [
    { type: "paragraph", content: "intro", children: [image(p.url)] },
  ];
  const post = content.create(author, {
    title: "A",
    visibility: "public",
    contentSchemaVersion: 2,
    contentJson: doc,
  });
  content.modify(post.id, "publish", { version: 1 });
  const read = () =>
    markdown(new Request("https://example.org"), {
      params: Promise.resolve({ id: String(post.publicId) }),
    });
  expect(await (await read()).text()).toContain("https://example.org" + p.url);
  expect((await media.file(p.id, "display", false)).mime).toBe("image/webp");
  content.modify(post.id, "edit", {
    version: 2,
    title: "B",
    contentJson: [],
    contentSchemaVersion: 2,
  });
  const [revision] = repo.history(post.id);
  expect(await (await read()).text()).not.toContain(p.url);
  expect(media.references(p.id)).toMatchObject([{ revisionId: revision.id }]);
  await expect(media.file(p.id, "display", false)).rejects.toMatchObject({
    status: 404,
  });
  await expect(media.remove(p.id)).rejects.toMatchObject({ status: 409 });
  expect(() => content.restore(post.id, revision.id, { version: 2 })).toThrow();
  const saved = content.restore(post.id, revision.id, { version: 3 });
  expect((await read()).status).toBe(404);
  expect(saved).toMatchObject({
    title: "A",
    status: "draft",
    contentJson: doc,
    publicId: post.publicId,
  });
  expect(repo.history(post.id)).toHaveLength(2);
  expect(media.references(p.id).some((r) => r.revisionId === null)).toBe(true);
});
it("rolls back post and revision on missing media, including v1 paragraph edits", () => {
  const old = [{ type: "paragraph", content: "original" }];
  const p = content.create(author, { title: "original", contentJson: old });
  expect(() =>
    content.modify(p.id, "edit", {
      version: 1,
      contentSchemaVersion: 2,
      contentJson: [image(mediaURL(crypto.randomUUID()))],
    }),
  ).toThrow();
  expect(repo.history(p.id)).toHaveLength(0);
  expect(content.adminPost(p.id)).toMatchObject({
    version: 1,
    contentJson: old,
  });
  content.modify(p.id, "edit", {
    version: 1,
    contentSchemaVersion: 2,
    contentJson: [{ type: "heading", content: "hello" }],
  });
  expect(repo.revision(p.id, repo.history(p.id)[0].id)).toMatchObject({
    contentJson: old,
    contentSchemaVersion: 1,
  });
});
it("denies unsafe URLs, unknown input and deeply nested blocks", () => {
  for (const item of [
    image("https://example.org/private.png"),
    image("/../../file"),
    { type: "html", content: "<script/>" },
    {
      type: "paragraph",
      content: [{ type: "link", href: "javascript:alert(1)", content: [] }],
    },
  ]) {
    expect(blocks.safeParse([item]).success).toBe(false);
  }
  let nested: unknown = [];
  for (let i = 0; i < 50; i++)
    nested = [{ type: "paragraph", content: "", children: nested }];
  expect(blocks.safeParse(nested).success).toBe(false);
});
it("preserves unsupported stored blocks and prevents accidental replacement", () => {
  const p = content.create(author, { title: "future", visibility: "public" });
  content.modify(p.id, "publish", { version: 1 });
  const source = JSON.stringify([{ type: "futureBlock", content: "<unsafe>" }]);
  database()
    .$client.prepare(
      "UPDATE posts SET content_json=?,content_schema_version=3 WHERE id=?",
    )
    .run(source, p.id);
  expect(content.adminPost(p.id).unsupported).toBe(true);
  expect(JSON.stringify(content.readPublic(String(p.publicId)))).not.toContain(
    "<unsafe>",
  );
  expect(() =>
    content.modify(p.id, "edit", { version: 2, contentJson: [] }),
  ).toThrow();
  expect(
    database()
      .$client.prepare("SELECT content_json FROM posts WHERE id=?")
      .pluck()
      .get(p.id),
  ).toBe(source);
});
it("copies only a thumbnail for the logo and rejects invalid menu changes", async () => {
  const initial = siteSettings(),
    pic = await picture();
  await saveSite({ ...initial, logo: pic.url });
  expect(logoBytes()).toEqual((await media.file(pic.id, "thumb", true)).data);
  await expect(media.file(pic.id, "display", false)).rejects.toMatchObject({
    status: 404,
  });
  for (const href of ["javascript:alert(1)", "//invalid.test", "https://"]) {
    await expect(
      saveSite({ ...initial, menu: [{ label: "bad", href }] }),
    ).rejects.toThrow();
  }
  expect(siteSettings().logo).toBe(pic.url);
  await saveSite(initial);
  expect(logoBytes().length).toBe(0);
});
it("defaults legacy appearance settings to empty filing numbers and stores them independently", async () => {
  const initial = siteSettings();
  const legacy = {
    name: initial.name,
    title: initial.title,
    description: initial.description,
    logo: initial.logo,
    menu: initial.menu,
  };
  await saveSite(legacy);
  expect(siteSettings()).toMatchObject({ icpFiling: "", policeFiling: "" });
  await saveSite({
    ...legacy,
    icpFiling: " 京ICP备12345678号-1 ",
    policeFiling: "   ",
  });
  expect(siteSettings()).toMatchObject({
    icpFiling: "京ICP备12345678号-1",
    policeFiling: "",
  });
  await expect(
    saveSite({ ...legacy, policeFiling: "1".repeat(65) }),
  ).rejects.toThrow();
  await saveSite(initial);
});
