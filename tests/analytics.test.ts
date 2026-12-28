import { it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users, analyticsEvents } from "@/core/database/schema";
import { create, modify } from "@/modules/content/service";
import {
  record,
  configure,
  cleanup,
  dayOf,
  shift,
} from "@/modules/analytics/events";
import { report } from "@/modules/analytics/report";
const root = mkdtempSync(path.join(tmpdir(), "analytics-"));
const author = crypto.randomUUID();
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: "d".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
    SITE_TIMEZONE: "Asia/Shanghai",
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
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
const now = Date.parse("2026-12-01T16:01:00Z");
const visitor = crypto.randomUUID();
const hit = {
  headers: new Headers({
    "user-agent": "Mozilla/5.0 Mobile",
    "x-forwarded-for": "203.0.113.10",
  }),
  target: "/",
  visitor,
  kind: "html",
  referrer: "https://example.net/private?name=secret",
} as const;
it("rotates identifiers at site midnight, deduplicates and stores only coarse attributes", () => {
  expect(dayOf(now)).toBe("2026-12-02");
  for (const delta of [-120000, 0, 5000, 15000]) record(hit, now + delta);
  record(
    {
      ...hit,
      visitor: crypto.randomUUID(),
      referrer: "http://127.0.0.1/private",
    },
    now,
  );
  const rows = database().select().from(analyticsEvents).all();
  expect(rows).toHaveLength(4);
  expect(rows[0].visitor).not.toBe(rows[1].visitor);
  expect(JSON.stringify(rows)).not.toMatch(
    /secret|203\.0|private|127\.0|Mozilla/,
  );
  expect(JSON.stringify(rows)).not.toContain(visitor);
  const r = report(7, now);
  expect(r.overview.today).toMatchObject({ pv: 3, uv: 2 });
  expect(r.trends).toHaveLength(7);
  expect(r.sources[0]).toEqual({ name: "example.net", hits: 3 });
  expect(r.devices[0].name).toBe("手机");
});
it("keeps resource type separate from inferred client and respects visibility", () => {
  const p = create(author, { title: "post", visibility: "public" });
  const target = p.publicId;
  record({ ...hit, target }, now);
  modify(p.id, "publish", { version: 1 });
  record({ ...hit, target }, now);
  for (const ua of ["GPTBot/1.0", "Bingbot/2.0", "curl/8"])
    record(
      { target, kind: "markdown", headers: new Headers({ "user-agent": ua }) },
      now,
    );
  record(
    {
      target: "/",
      kind: "index",
      headers: new Headers({ "user-agent": "ClaudeBot" }),
    },
    now,
  );
  const r = report(30, now);
  expect(r.overview.today).toMatchObject({
    agents: 2,
    crawlers: 1,
    unknown: 1,
    index: 1,
    markdown: 3,
  });
  expect(r.topPosts[0].hits).toBe(1);
  expect(r.agentPosts[0].hits).toBe(1);
  modify(p.id, "edit", { version: 2, visibility: "unlisted" });
  record({ ...hit, target }, now + 20000);
  expect(report(7, now).agentPosts).toEqual([]);
  expect(
    database()
      .select()
      .from(analyticsEvents)
      .all()
      .filter((x) => x.postId === p.id),
  ).toHaveLength(4);
});
it("ignores privacy signals, admin sessions, prefetch, forged bot views and disabled collection", () => {
  const count = () => database().select().from(analyticsEvents).all().length;
  const before = count();
  for (const [k, v] of [
    ["dnt", "1"],
    ["sec-gpc", "1"],
    ["cookie", "cms_session=test"],
    ["purpose", "prefetch"],
    ["user-agent", "Googlebot"],
  ])
    record(
      {
        ...hit,
        visitor: crypto.randomUUID(),
        headers: new Headers({ [k]: v }),
      },
      now,
    );
  configure({ enabled: false, retentionDays: 1 });
  record({ ...hit, visitor: crypto.randomUUID() }, now);
  expect(count()).toBe(before - 1);
  expect(cleanup(shift(dayOf(now), 1))).toBe(before - 1);
  expect(count()).toBe(0);
  expect(() => configure({ enabled: true, retentionDays: 0 })).toThrow();
  expect(() => report(20000)).toThrow();
});
