import journal from "../drizzle/meta/_journal.json";
import { it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, readdirSync, copyFileSync, rmSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { config } from "@/core/config";
import { database, connect, check } from "@/core/database";
import { maintain } from "@/core/database/maintenance";
import { sessions, users } from "@/core/database/schema";
import { setupCode, validCode, randomToken } from "@/modules/auth/token";
import * as auth from "@/modules/auth/service";

const root = mkdtempSync(path.join(tmpdir(), "cms-"));
const env = {
  APP_URL: "http://localhost:3000",
  APP_SECRET: randomToken(),
  DATA_DIR: root,
  DATABASE_URL: "file:" + path.join(root, "test.sqlite"),
};
const data = { username: "owner", password: randomToken() };
beforeAll(async () => {
  Object.assign(process.env, env);
  await maintain("db:migrate");
});
afterAll(() => {
  database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
it("rejects unsafe configuration", () => {
  for (const overrides of [
    { APP_SECRET: "short" },
    { APP_URL: "http://example.com" },
    { DATABASE_URL: "file:../outside" },
  ])
    expect(() => config({ ...env, ...overrides })).toThrow();
});
it("expires setup codes and limits attempts", () => {
  expect(validCode(setupCode(Date.now() - 901000))).toBe(false);
  const attempt = auth.rateLimit();
  for (let i = 0; i < 10; i++) attempt();
  expect(attempt).toThrow();
});
it("allows only one owner under concurrent setup, stores hashes and expires sessions", async () => {
  const request = { ...data, code: setupCode() };
  const results = await Promise.allSettled([
    auth.setup(request),
    auth.setup(request),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const db = database();
  expect(db.$client.pragma("journal_mode", { simple: true })).toBe("wal");
  expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  expect(db.select().from(users).get()?.passwordHash).toMatch(/^\$argon2id/);
  const token = await auth.login(data);
  expect(db.select().from(sessions).get()?.tokenHash).not.toBe(token);
  expect(auth.current(token)?.username).toBe(data.username);
  db.update(sessions).set({ expiresAt: 0 }).run();
  expect(auth.current(token)).toBeUndefined();
});
it("reapplies migrations safely and restores snapshot on separate connection", async () => {
  await maintain("db:migrate");
  const dir = path.join(root, "backups");
  const before = readdirSync(dir);
  await maintain("db:prepare");
  expect(readdirSync(dir)).toEqual(before);
  const target = path.join(root, "restored.sqlite");
  copyFileSync(path.join(dir, readdirSync(dir)[0]), target);
  const restored = connect(target);
  try {
    check(restored.$client);
    expect(restored.select().from(users).get()?.username).toBe(data.username);
    expect(
      restored.$client.prepare("SELECT * FROM __drizzle_migrations").all(),
    ).toHaveLength(journal.entries.length);
  } finally {
    restored.$client.close();
  }
});
