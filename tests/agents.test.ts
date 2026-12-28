import { claim, pending } from "@/modules/agent/review";
import sharp from "sharp";
import { uploadImage } from "@/modules/agent/images";
import { file } from "@/modules/media/service";
import { get, list, writeDraft } from "@/modules/agent/drafts";
import { adminPost, modify } from "@/modules/content/service";
import { expect, it, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users } from "@/core/database/schema";
import { manage, identify, dashboard, charge } from "@/modules/agent/identity";
const root = mkdtempSync(path.join(tmpdir(), "inknest-agent-")),
  owner = crypto.randomUUID();
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "f".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: owner,
      username: "admin",
      displayName: "Owner",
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
function writer(name: string) {
  const { token } = manage(owner, { action: "create", name });
  return identify("Bearer " + token);
}
it("issues a single secret, rotates, disables and revokes it without exposing hashes", () => {
  const a = writer("writer");
  expect(JSON.stringify(dashboard(owner))).not.toContain(a.tokenHash);
  const { id, token } = manage(owner, { action: "rotate", id: a.id });
  expect(() => charge(a)).toThrow();
  expect(JSON.stringify(dashboard(owner))).not.toContain(token);
  const auth = () => identify("Bearer " + token);
  expect(auth().id).toBe(id);
  manage(owner, { action: "enable", enabled: false, id });
  expect(auth).toThrow();
  manage(owner, { action: "enable", enabled: true, id });
  expect(auth().enabled).toBe(true);
  manage(owner, { action: "revoke", id });
  expect(auth).toThrow();
  expect(() =>
    manage(owner, { action: "create", name: "bad", publish: true }),
  ).toThrow();
});
it("isolates writer drafts and refuses publication fields, stale edits and admin revisions", () => {
  const a = writer("A"),
    b = writer("B");
  const data = { title: "Draft", markdown: "# First" };
  for (const patch of [
    { type: "page" },
    { visibility: "public" },
    { status: "published" },
    { pageNav: true },
    { contentJson: [] },
  ]) {
    expect(() => writeDraft(a, { ...data, ...patch })).toThrow();
  }
  const p = writeDraft(a, data);
  expect(adminPost(p.id)).toMatchObject({
    type: "post",
    visibility: "private",
    status: "draft",
  });
  expect(list(b)).toEqual([]);
  expect(() => get(b, p.id)).toThrow();
  expect(() => writeDraft(b, { title: "other", version: 1 }, p.id)).toThrow();
  expect(
    writeDraft(a, { version: 1, markdown: "**Hello**" }, p.id).version,
  ).toBe(2);
  expect(() => writeDraft(a, { version: 1, title: "stale" }, p.id)).toThrow();
  modify(p.id, "edit", { version: 2, title: "Owner edit" });
  expect(() => get(a, p.id)).toThrow();
  expect(() => writeDraft(a, { version: 3, title: "replace" }, p.id)).toThrow();
});
it("rolls back draft quotas on failure and rejects further writes at the limit", () => {
  const a = writer("quota");
  manage(owner, {
    action: "configure",
    id: a.id,
    name: a.name,
    canUpload: true,
    uploadMiB: 1,
    draftLimit: 1,
  });
  const input = { title: "First", markdown: "Body" };
  expect(() => writeDraft(a, { ...input, tags: ["not-public"] })).toThrow();
  writeDraft(a, input);
  expect(() => writeDraft(a, input)).toThrow(/额度/);
  expect(list(a)).toHaveLength(1);
});
it("deduplicates owned images, checks visibility and quotas and converts GFM", async () => {
  const a = writer("Images"),
    b = writer("Foreign");
  const bytes = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const f = new File([new Uint8Array(bytes)], "test.png", {
    type: "image/png",
  });
  const image = await uploadImage(a, f);
  expect((await uploadImage(a, f)).id).toBe(image.id);
  const input = {
    title: "GFM",
    markdown:
      "# Guide\n\n![test](" +
      image.url +
      ")\n\n|a|b|\n|-|-|\n|1|2|\n\n~~~js\nfoo()\n~~~",
  };
  expect(() => writeDraft(b, input)).toThrow();
  const p = writeDraft(a, input);
  expect(adminPost(p.id).contentJson.map((b) => b.type)).toEqual([
    "heading",
    "image",
    "table",
    "codeBlock",
  ]);
  await expect(file(image.id, "display", false)).rejects.toThrow();
  for (const markdown of [
    "![x](https://example.org/a.png)",
    "<script>bad</script>",
    "[raw](/downloads/other)",
  ])
    expect(() => writeDraft(a, { ...input, markdown })).toThrow();
  manage(owner, {
    action: "configure",
    id: b.id,
    name: b.name,
    canUpload: true,
    draftLimit: 1,
    uploadMiB: 0,
  });
  await expect(uploadImage(b, f)).rejects.toThrow(/额度/);
  manage(owner, {
    action: "configure",
    id: b.id,
    name: b.name,
    canUpload: false,
    draftLimit: 1,
    uploadMiB: 1,
  });
  await expect(uploadImage(b, f)).rejects.toThrow(/上传权限/);
  expect(dashboard(owner).writers.find((w) => w.id === a.id)?.bytesUsed).toBe(
    bytes.length,
  );
});
it("compares the reviewed version, locks the draft and never restores access after unpublishing", () => {
  const a = writer("Review");
  const p = writeDraft(a, { title: "Ready", markdown: "Review me" });
  expect(pending(owner, p.id)[0].writer).toBe("Review");
  expect(() => modify(p.id, "publish", { version: 1 })).toThrow(/接管/);
  writeDraft(a, { version: 1, title: "Changed" }, p.id);
  expect(() => claim(owner, p.id, { version: 1 })).toThrow(/刷新/);
  claim(owner, p.id, { version: 2 });
  expect(adminPost(p.id).status).toBe("draft");
  expect(() => get(a, p.id)).toThrow();
  expect(() => writeDraft(a, { version: 2, title: "late" }, p.id)).toThrow();
  modify(p.id, "publish", { version: 2 });
  modify(p.id, "unpublish", { version: 3 });
  expect(() => get(a, p.id)).toThrow();
});
