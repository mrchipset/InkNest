import {
  dateLabel,
  catalog,
  search,
  paginate,
} from "@/modules/content/catalog";
import { it, expect, beforeAll, afterAll, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { publicIds, users, posts } from "@/core/database/schema";
import { pageMenu, listPages, reorderPages } from "@/modules/content/pages";
import * as cms from "@/modules/content/service";
import { documents } from "@/modules/content/discovery";
import { GET as index } from "@/app/llms.txt/route";
import { GET as feed } from "@/app/rss.xml/route";
import { GET as sitemap } from "@/app/sitemap.xml/route";
import {
  changeSeries,
  publicSeries,
  manageSeries,
} from "@/modules/content/series";
import { GET as seriesMarkdown } from "@/app/api/series/[id]/route";
import { GET as robots } from "@/app/robots.txt/route";
import { documentMetadata, StructuredData } from "@/app/seo";
import { GET as markdown } from "@/app/api/markdown/[id]/route";
const root = mkdtempSync(path.join(tmpdir(), "content-"));
const author = crypto.randomUUID();
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "a".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: author,
      username: "test",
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
it("starts at 1, accepts explicit IDs, advances monotonically and never rewrites IDs", () => {
  const first = cms.create(author, { title: "first" });
  expect(first.publicId).toBe(1);
  cms.modify(first.id, "delete", { version: 1 });
  expect(cms.create(author, { title: "second" }).publicId).toBe(2);
  const db = database();
  db.insert(publicIds).values({ id: 42 }).run();
  db.insert(publicIds).values({ id: 9 }).run();
  db.insert(posts)
    .values({
      id: crypto.randomUUID(),
      publicId: 42,
      authorId: author,
      type: "post",
      title: "fixture",
      slug: "old",
      excerpt: "",
      contentJson: [],
      createdAt: 1,
      updatedAt: 1,
      status: "published",
      visibility: "public",
      publishedAt: 1,
    })
    .run();
  expect(cms.readPublic("42")?.canonicalUrl).toBe(
    "https://example.org/archives/42/",
  );
  expect(() => db.insert(publicIds).values({ id: 42 }).run()).toThrow();
  expect(cms.create(author, { title: "next" }).publicId).toBe(43);
  expect(() => db.update(posts).set({ publicId: 9 }).run()).toThrow();
});
it("shares stricter discovery rules across pages and posts", () => {
  const page = cms.create(author, {
    title: "GEO page",
    type: "page",
    slug: "geo",
    visibility: "public",
  });
  const hidden = cms.create(author, {
    title: "GEO unlisted",
    visibility: "unlisted",
  });
  const draft = cms.create(author, {
    title: "GEO draft",
    visibility: "public",
  });
  for (const p of [page, hidden]) cms.modify(p.id, "publish", { version: 1 });
  expect(cms.readPublic(String(hidden.publicId))).toBeDefined();
  const hiddenRow = cms.readPublic(String(hidden.publicId))!;
  expect(documentMetadata(hiddenRow).alternates?.types).toBeUndefined();
  expect(StructuredData({ row: hiddenRow })).toBeNull();
  const pageRow = cms.readPublic(String(page.publicId))!;
  expect(documentMetadata(pageRow).alternates?.types?.["text/markdown"]).toBe(
    "https://example.org/archives/" + page.publicId + ".md",
  );
  expect(documentMetadata(pageRow).openGraph?.url).toBe(
    "https://example.org/geo",
  );
  const data = StructuredData({ row: { ...pageRow, title: "</script>" } })!;
  expect(data.props.dangerouslySetInnerHTML.__html).not.toContain("</script>");
  for (const p of [hidden, draft])
    expect(cms.readPublic(String(p.publicId), true)).toBeUndefined();
  expect(documents().filter((r) => r.title.startsWith("GEO"))).toEqual([
    expect.objectContaining({
      canonical: "https://example.org/geo",
      markdown: "https://example.org/archives/" + page.publicId + ".md",
    }),
  ]);
  for (const p of [page, hidden, draft])
    cms.modify(p.id, "delete", { version: p === draft ? 1 : 2 });
  expect(documents().some((r) => r.title.startsWith("GEO"))).toBe(false);
});
it("keeps canonical URL after title/slug changes and rejects stale writes", () => {
  const p = cms.create(author, { title: "first", visibility: "public" });
  expect(cms.readPublic(String(p.publicId))).toBeUndefined();
  cms.modify(p.id, "publish", { version: 1 });
  cms.modify(p.id, "edit", { version: 2, title: "new", slug: "another" });
  expect(cms.readPublic(String(p.publicId))).toMatchObject({
    title: "new",
    slug: "another",
    canonicalUrl: p.canonicalUrl,
  });
  expect(() => cms.modify(p.id, "edit", { version: 2, title: "lost" })).toThrow(
    expect.objectContaining({ status: 409 }),
  );
  expect(() => cms.modify(p.id, "edit", { version: 3, publicId: 5 })).toThrow();
  expect(cms.readPublic("0" + p.publicId)).toBeUndefined();
  cms.modify(p.id, "delete", { version: 3 });
  expect(cms.readPublic(String(p.publicId))).toBeUndefined();
  cms.modify(p.id, "restore", { version: 4 });
  expect(cms.adminPost(p.id)).toMatchObject({
    status: "draft",
    publicId: p.publicId,
  });
});
it("prevents private notes and private taxonomy from leaking", () => {
  const tag = cms.taxonomy("tags", "POST", undefined, {
    name: "secret",
    slug: "secret",
  }) as { id: string };
  expect(() =>
    cms.create(author, { type: "note", title: "secret", visibility: "public" }),
  ).toThrow();
  const p = cms.create(author, {
    type: "note",
    title: "secret",
    tagIds: [tag.id],
  });
  expect(() => cms.modify(p.id, "publish", { version: 1 })).toThrow(/不能发布/);
  expect(() =>
    cms.modify(p.id, "schedule", {
      version: 1,
      scheduledAt: Date.now() + 60000,
    }),
  ).toThrow(/不能发布/);
  expect(() =>
    cms.modify(p.id, "edit", { version: 1, visibility: "unlisted" }),
  ).toThrow();
  expect(cms.readPublic(String(p.publicId))).toBeUndefined();
  expect(cms.browse({ q: "secret" }, "public").data).toHaveLength(0);
  expect(cms.terms("tags", true)).toHaveLength(0);
  expect(catalog().tags).toHaveLength(0);
  expect(search(catalog().rows, "secret")).toHaveLength(0);
});
it("limits unlisted and page content to direct reads", () => {
  for (const data of [
    { visibility: "unlisted" },
    { visibility: "public", type: "page" },
  ]) {
    const p = cms.create(author, { title: "direct", ...data });
    cms.modify(p.id, "publish", { version: 1 });
    expect(cms.readPublic(String(p.publicId))?.id).toBe(p.id);
    expect(cms.browse({ q: "direct" }, "public").data).toHaveLength(0);
    expect(search(catalog().rows, "direct")).toHaveLength(0);
  }
});
it("rejects category cycles and rolls back invalid relation writes", () => {
  const category = (name: string, parentId?: string) =>
    (
      cms.taxonomy("categories", "POST", undefined, {
        name,
        slug: name,
        parentId,
      }) as { id: string }
    ).id;
  const a = category("a"),
    b = category("b", a);
  expect(() =>
    cms.taxonomy("categories", "PATCH", a, { parentId: b }),
  ).toThrow();
  const p = cms.create(author, { title: "original", categoryIds: [b] });
  expect(() =>
    cms.modify(p.id, "edit", {
      title: "changed",
      version: 1,
      categoryIds: [crypto.randomUUID()],
    }),
  ).toThrow();
  expect(cms.adminPost(p.id)).toMatchObject({
    title: "original",
    categoryIds: [b],
    version: 1,
  });
});
it("does not expose a scheduled post early", () => {
  const p = cms.create(author, { title: "schedule", visibility: "public" });
  const scheduledAt = Date.now() + 60000;
  cms.modify(p.id, "schedule", { version: 1, scheduledAt });
  expect(cms.readPublic(String(p.publicId))).toBeUndefined();
  vi.useFakeTimers();
  try {
    vi.setSystemTime(scheduledAt);
    expect(cms.readPublic(String(p.publicId))?.publishedAt).toBe(scheduledAt);
  } finally {
    vi.useRealTimers();
  }
});
it("searches visible text across inline formatting and paginates without changing excerpts", () => {
  const p = cms.create(author, {
    title: "catalog-example",
    contentSchemaVersion: 2,
    visibility: "public",
    contentJson: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "墨巢", styles: {} },
          { type: "text", text: "TEST", styles: { italic: true } },
        ],
      },
    ],
  });
  cms.modify(p.id, "publish", { version: 1 });
  const hits = search(catalog().rows, "巢test");
  expect(hits.map((e) => e.id)).toEqual([p.id]);
  expect(paginate(hits, "-1")).toMatchObject({
    page: 1,
    rows: [{ blurb: "墨巢TEST" }],
  });
  expect(cms.adminPost(p.id).excerpt).toBe("");
});
it("uses the configured site timezone at month boundaries", () => {
  vi.stubEnv("SITE_TIMEZONE", "Asia/Shanghai");
  try {
    expect(dateLabel(Date.parse("2026-02-28T20:00:00Z"))).toBe("2026-03-01");
  } finally {
    vi.unstubAllEnvs();
  }
});
it("keeps numeric page links and reserves page paths across visibility changes", () => {
  const p = cms.create(author, {
    type: "page",
    title: "About",
    slug: "About",
    visibility: "public",
  });
  expect(cms.readPage("about")).toBeUndefined();
  expect(() =>
    cms.create(author, { type: "page", slug: "about", title: "Duplicate" }),
  ).toThrow(/已使用/);
  expect(() => cms.modify(p.id, "edit", { version: 1, slug: "admin" })).toThrow(
    /保留/,
  );
  cms.modify(p.id, "publish", { version: 1 });
  expect(cms.readPage("about")?.id).toBe(p.id);
  expect(cms.readPublic(String(p.publicId))?.canonicalUrl).toBe(
    "https://example.org/about",
  );
  cms.modify(p.id, "edit", {
    version: 2,
    slug: "关于",
    visibility: "unlisted",
  });
  expect(cms.readPage("about")).toBeUndefined();
  expect(cms.readPage("关于")?.id).toBe(p.id);
  cms.modify(p.id, "delete", { version: 3 });
  expect(cms.readPage("关于")).toBeUndefined();
});
it("derives navigation from published public pages and keeps manual links intact", () => {
  expect(() => cms.create(author, { title: "Post", pageNav: true })).toThrow();
  const p = cms.create(author, {
    type: "page",
    title: "Nav",
    slug: "links",
    visibility: "public",
    pageNav: true,
  });
  expect(pageMenu([])).toEqual([]);
  cms.modify(p.id, "publish", { version: 1 });
  expect(pageMenu([])).toEqual([{ label: "Nav", href: "/links" }]);
  const manual = [{ href: "/links/", label: "Manual" }];
  expect(pageMenu(manual)).toEqual(manual);
  cms.modify(p.id, "edit", { version: 2, visibility: "unlisted" });
  expect(pageMenu([])).toEqual([]);
  cms.modify(p.id, "edit", {
    version: 3,
    visibility: "public",
    slug: "resources",
  });
  expect(pageMenu([])[0].href).toBe("/resources");
  cms.modify(p.id, "unpublish", { version: 4 });
  expect(pageMenu([])).toEqual([]);
});
it("orders navigation and rejects stale or incomplete page lists", () => {
  const pages = ["Projects", "Photos"].map((title) =>
    cms.create(author, {
      title,
      type: "page",
      visibility: "public",
      pageNav: true,
    }),
  );
  pages.forEach((p) => cms.modify(p.id, "publish", { version: 1 }));
  const previous = listPages().map((p) => p.id),
    order = previous.slice().reverse();
  expect(() => reorderPages({ previous, order: order.slice(1) })).toThrow();
  reorderPages({ previous, order });
  expect(listPages().map((p) => p.id)).toEqual(order);
  expect(pageMenu([]).map((m) => m.label)).toEqual(["Photos", "Projects"]);
  expect(() => reorderPages({ previous, order })).toThrow(/刷新/);
  expect(cms.adminPost(pages[0].id).version).toBe(2);
});
it("accepts registered theme templates on standalone pages only", () => {
  expect(() =>
    cms.create(author, { title: "Article", pageTemplate: "wide" }),
  ).toThrow();
  expect(() =>
    cms.create(author, {
      title: "Invalid",
      type: "page",
      pageTemplate: "toString",
    }),
  ).toThrow();
  const page = cms.create(author, {
    title: "Profile",
    type: "page",
    pageTemplate: "profile",
    visibility: "public",
  });
  cms.modify(page.id, "publish", { version: 1 });
  expect(cms.readPublic(String(page.publicId))?.pageTemplate).toBe("profile");
});
it("paginates agent discovery and rechecks publication on every request", async () => {
  const req = new Request("https://untrusted.example/llms.txt");
  const read = (p: { publicId: number }) =>
    markdown(req, { params: Promise.resolve({ id: String(p.publicId) }) });
  for (const state of [
    "draft",
    "unlisted",
    "private",
    "scheduled",
    "note",
    "deleted",
  ]) {
    const p = cms.create(author, {
      title: "Confidential " + state,
      type: state === "note" ? "note" : "post",
      visibility:
        state === "note" || state === "private"
          ? "private"
          : state === "unlisted"
            ? "unlisted"
            : "public",
    });
    if (state === "scheduled")
      cms.modify(p.id, "schedule", {
        version: 1,
        scheduledAt: Date.now() + 60000,
      });
    if (["private", "unlisted", "deleted"].includes(state))
      cms.modify(p.id, "publish", { version: 1 });
    if (state === "deleted") cms.modify(p.id, "delete", { version: 2 });
    expect((await read(p)).status).toBe(404);
    for (const response of [feed(), sitemap()]) {
      expect(await response.text()).not.toContain(
        "/archives/" + p.publicId + "/",
      );
    }
  }
  for (let i = 0; i < 21; i++) {
    const row = cms.create(author, {
      title: "Listed " + i,
      visibility: "public",
    });
    cms.modify(row.id, "publish", { version: 1 });
  }
  const p = cms.create(author, {
    title: "Visible document <A&B>",
    visibility: "public",
    contentJson: [{ type: "paragraph", content: "正文" }],
  });
  cms.modify(p.id, "publish", { version: 1 });
  const first = await index(req).text();
  const rss = await feed().text();
  expect(rss.match(/<item>/g)).toHaveLength(20);
  expect(rss).toContain("Visible document &lt;A&amp;B&gt;");
  expect(rss).not.toContain("<A&B>");
  expect(await sitemap().text()).toContain(
    "<loc>https://example.org/archives/" + p.publicId + "/</loc>",
  );
  expect(await robots().text()).toContain(
    "Sitemap: https://example.org/sitemap.xml",
  );
  expect(first).toContain("https://example.org/archives/" + p.publicId + ".md");
  expect(first).toContain("/llms.txt?page=2");
  expect(first).not.toMatch(/Confidential|untrusted.example/);
  const second = await index(new Request(req.url + "?page=2")).text();
  expect(second).toContain("[Listed 0]");
  expect(second).not.toMatch(/Confidential|Visible document/);
  expect(index(new Request(req.url + "?page=0")).status).toBe(404);
  const doc = await read(p);
  expect(doc.headers.get("content-type")).toContain("text/markdown");
  expect(await doc.text()).toContain("正文");
  cms.modify(p.id, "edit", { version: 2, title: "Changed title" });
  expect(await (await read(p)).text()).toContain("Changed title");
  cms.modify(p.id, "unpublish", { version: 3 });
  expect((await read(p)).status).toBe(404);
  expect(await index(req).text()).not.toContain("Changed title");
  expect(await feed().text()).not.toContain("Changed title");
  expect(await sitemap().text()).not.toContain("/archives/" + p.publicId + "/");
});
it("keeps chapter order, visibility and discovery consistent across series edits", async () => {
  const a = cms.create(author, { title: "Part A", visibility: "public" }),
    b = cms.create(author, { title: "Part B", visibility: "public" }),
    hidden = cms.create(author, {
      title: "Secret chapter",
      visibility: "unlisted",
    }),
    draft = cms.create(author, { title: "Draft chapter" }),
    page = cms.create(author, {
      title: "Page",
      type: "page",
      slug: "fixturepage",
    });
  for (const p of [a, b, hidden]) cms.modify(p.id, "publish", { version: 1 });
  const create = {
    action: "create",
    title: "Course",
    description: "An index",
    featured: true,
    published: true,
    rank: 1,
    ids: [b.id, hidden.id, draft.id, a.id],
  };
  const id = changeSeries(create).id!;
  expect(publicSeries({ post: hidden.publicId })).toEqual([]);
  expect(
    publicSeries({ post: a.publicId })[0].items.map((p) => p.title),
  ).toEqual(["Part B", "Part A"]);
  const req = new Request("https://example.org/llms.txt");
  const read = () =>
    seriesMarkdown(req, { params: Promise.resolve({ id: String(id) }) });
  expect(await (await read()).text()).not.toMatch(
    /Secret chapter|Draft chapter/,
  );
  expect(await index(req).text()).toContain("/series/" + id + ".md");
  expect(await sitemap().text()).toContain("/series/" + id + "</loc>");
  for (const ids of [[page.id], [b.id], [b.id, b.id], [crypto.randomUUID()]])
    expect(() => changeSeries({ ...create, ids })).toThrow();
  expect(manageSeries().groups).toHaveLength(1);
  const edit = {
    ...create,
    action: "update",
    id,
    version: 1,
    ids: [a.id, b.id],
  };
  changeSeries(edit);
  expect(() => changeSeries(edit)).toThrow();
  expect(publicSeries()[0].items.map((p) => p.title)).toEqual([
    "Part A",
    "Part B",
  ]);
  cms.modify(a.id, "delete", { version: 2 });
  expect(publicSeries()[0].items).toHaveLength(1);
  cms.modify(b.id, "unpublish", { version: 2 });
  expect((await read()).status).toBe(404);
  expect(await sitemap().text()).not.toContain("/series/");
  cms.modify(b.id, "publish", { version: 3 });
  changeSeries({ ...edit, version: 2, published: false });
  expect(publicSeries()).toHaveLength(0);
  expect(await index(req).text()).not.toContain("/series/");
  changeSeries({ action: "delete", id, version: 3 });
  expect(cms.readPublic(String(b.publicId))?.title).toBe("Part B");
  expect(manageSeries().choices.find((p) => p.id === b.id)?.owner).toBeNull();
});
