import { beforeAll, afterAll, it, expect, vi } from "vitest";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { config } from "@/core/config";
import { saveSettings } from "@/core/settings";
import { logEvent, recentEvents } from "@/core/events";
import { database } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { users, posts } from "@/core/database/schema";
import { saveState } from "@/core/recovery";
import { operation } from "@/core/operation";
import { create, modify } from "@/modules/content/service";
import { tick } from "@/modules/operations/scheduler";
import { wallTime, resolveTime } from "@/modules/operations/time";
import { diagnostics } from "@/modules/operations/diagnostics";
import { dayOf } from "@/modules/analytics/events";
import { trackBundle, prune, managedIds } from "@/modules/backup/retention";
import { exportBackup } from "@/modules/backup/bundle";
const root = mkdtempSync(path.join(tmpdir(), "operations-")),
  author = crypto.randomUUID();
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://private.example.org",
    APP_SECRET: "f".repeat(64),
    DATA_DIR: root,
    DATABASE_URL: "file:" + path.join(root, "site.sqlite"),
    SITE_TIMEZONE: "UTC",
    MAX_UPLOAD_BYTES: "10485760",
  });
  await maintain("db:migrate");
  database()
    .insert(users)
    .values({
      id: author,
      username: "testowner",
      displayName: "Owner",
      passwordHash: "private-hash",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
it("validates operational overrides and applies the server upload ceiling", () => {
  const data = { timezone: "Asia/Shanghai", uploadBytes: 1048576, keep: 2 };
  for (const patch of [
    { timezone: "Invalid/Zone" },
    { keep: 1 },
    { keep: -1 },
    { APP_SECRET: "xx" },
    { uploadBytes: 10485761 },
  ])
    expect(() => saveSettings(root, { ...data, ...patch }, 10485760)).toThrow();
  const when = Date.parse("2026-12-30T20:00:00Z");
  expect(dayOf(when)).toBe("2026-12-30");
  saveSettings(root, data, config().maxBytes);
  expect(dayOf(when)).toBe("2026-12-31");
  expect(config().MAX_UPLOAD_BYTES).toBe(1048576);
  expect(
    config({ ...process.env, MAX_UPLOAD_BYTES: "512" }).MAX_UPLOAD_BYTES,
  ).toBe(512);
  saveSettings(root, { timezone: null, uploadBytes: null, keep: 0 }, 10485760);
  expect(config().SITE_TIMEZONE).toBe("UTC");
});
it("converts local minutes including non-hour offsets and rejects DST gaps and folds", () => {
  expect(resolveTime("2026-12-31T04:00", "Asia/Shanghai")).toBe(
    Date.parse("2026-12-30T20:00:00Z"),
  );
  expect(
    wallTime(
      resolveTime("2026-01-01T00:00", "Asia/Kathmandu"),
      "Asia/Kathmandu",
    ),
  ).toBe("2026-01-01T00:00");
  for (const value of [
    "2026-03-08T02:30",
    "2026-11-01T01:30",
    "2026-02-30T17:00",
  ])
    expect(() => resolveTime(value, "America/New_York")).toThrow();
});
it("publishes due posts and pages once without reads, respecting maintenance, locks and cancellations", async () => {
  const now = Date.now(),
    due = now + 60000;
  for (const type of ["post", "page"] as const) {
    const p = create(author, {
      type,
      title: "private-title",
      visibility: "public",
    });
    modify(p.id, "schedule", { version: 1, scheduledAt: due });
  }
  const p = create(author, { title: "cancel" });
  modify(p.id, "schedule", { version: 1, scheduledAt: due });
  modify(p.id, "unpublish", { version: 2 });
  expect(await tick()).toBe(0);
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(due + 1000);
    const { state } = config();
    saveState(root, { ...state, maintenance: true });
    expect(await tick()).toBe(0);
    saveState(root, state);
    await operation("control", async () => expect(await tick()).toBe(0));
    expect(await tick()).toBe(2);
    expect(await tick()).toBe(0);
    const rows = database().select().from(posts).all();
    expect(
      rows.filter(
        (r) =>
          r.publishedAt === due && r.version === 3 && r.scheduledAt === null,
      ),
    ).toHaveLength(2);
    expect(rows.find((r) => r.id === p.id)?.status).toBe("draft");
  } finally {
    vi.useRealTimers();
  }
});
it("limits logs to approved fields and rotates oversized files", () => {
  const file = path.join(root, ".inknest-events.jsonl");
  writeFileSync(file, " ".repeat(524288));
  const extra = {
    module: "auth" as const,
    event: "request" as const,
    status: 401,
    password: "private-password",
    url: "/private-url",
    code: "private-token",
  };
  logEvent(extra);
  const text = readFileSync(file, "utf8");
  expect(text).not.toMatch(/private|password|url/);
  expect(existsSync(file + ".1")).toBe(true);
  expect(recentEvents()[0]).toMatchObject({
    module: "auth",
    status: 401,
    code: "CHECK_FAILED",
  });
});
it("counts storage and prunes only registered verified bundles, protecting the last restore", async () => {
  const folder = path.join(root, "backups");
  mkdirSync(folder);
  const keys = [
    "manual-1700000000000-11111111",
    "manual-1700000000001-22222222",
    "manual-1700000000002-33333333",
    "manual-1700000000003-44444444",
  ];
  for (const id of keys) {
    await exportBackup(path.join(folder, id));
    await trackBundle(folder, id);
  }
  const unmanaged = "manual-1600000000000-ffffffff";
  for (const name of [unmanaged, "before-1700000000000-11111111", "old.sqlite"])
    writeFileSync(path.join(folder, name), "keep");
  const info = await diagnostics();
  expect(info.database.ok).toBe(true);
  expect(info.disk?.total).toBeGreaterThan(0);
  expect(info.backups).toBeGreaterThan(1000);
  expect(info.managed).toBe(4);
  const text = JSON.stringify(info);
  for (const secret of [
    author,
    "testowner",
    "private",
    root,
    process.env.APP_SECRET!,
  ])
    expect(text).not.toContain(secret);
  expect(await prune(folder, 0)).toBe(0);
  expect(await prune(folder, 2, keys[0])).toBe(1);
  expect(await managedIds(folder)).toEqual([keys[3], keys[2], keys[0]]);
  expect(existsSync(path.join(folder, unmanaged))).toBe(true);
  writeFileSync(path.join(folder, keys[2], "database", "cms.sqlite"), "bad");
  await expect(prune(folder, 2)).rejects.toThrow();
  expect(existsSync(path.join(folder, keys[0]))).toBe(true);
});
