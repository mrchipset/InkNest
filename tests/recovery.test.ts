import { beforeAll, afterAll, it, expect, vi } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import * as storage from "@/core/database";
import { config } from "@/core/config";
import { maintain } from "@/core/database/maintenance";
import { setupCode, randomToken } from "@/modules/auth/token";
import { login, setup, current, changePassword } from "@/modules/auth/service";
import { operation } from "@/core/operation";
import { saveState } from "@/core/recovery";
import { manageBackup, overview } from "@/modules/backup/control";
import { create } from "@/modules/content/service";
import { manage } from "@/modules/agent/identity";
import { agents, posts } from "@/core/database/schema";
const root = mkdtempSync(path.join(tmpdir(), "recovery-"));
const original = path.join(root, "custom.sqlite");
const username = "owner",
  password = randomToken();
let token: string, user: string;
const command = (action: string, opts: Record<string, unknown> = {}) =>
  manageBackup(token, { action, ...opts });
beforeAll(async () => {
  Object.assign(process.env, {
    APP_URL: "https://example.org",
    APP_SECRET: randomToken(),
    DATA_DIR: root,
    DATABASE_URL: "file:" + original,
  });
  await maintain("db:migrate");
  await setup({ username, password, code: setupCode() });
  token = await login({ username, password });
  user = current(token)!.userId;
});
afterAll(() => {
  storage.database().$client.close();
  rmSync(root, { recursive: true, force: true });
});
it("refuses to initialize an empty database if the selected instance is missing", async () => {
  const { state } = config();
  try {
    saveState(root, { ...state, active: crypto.randomUUID() });
    await expect(maintain("db:prepare")).rejects.toThrow(/missing/);
  } finally {
    saveState(root, state);
  }
});
it("serializes maintenance against ongoing site requests and other control commands", async () => {
  await operation("site", async () => {
    await expect(command("maintenance", { enabled: true })).rejects.toThrow(
      /其他操作/,
    );
  });
  await operation("control", async () => {
    await expect(operation("site", async () => true)).rejects.toThrow(
      /其他操作/,
    );
    await expect(command("create")).rejects.toThrow(/其他操作/);
  });
  await expect(
    manageBackup(undefined, { action: "create" }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(command("verify", { id: "../test" })).rejects.toThrow();
});
it("leaves the original active after damaged input or a failed connection probe", async () => {
  const { list } = await overview();
  expect(list).toHaveLength(0);
  await command("create");
  const id = (await overview()).list[0].id;
  await expect(command("restore", { id, password })).rejects.toMatchObject({
    status: 409,
  });
  await command("maintenance", { enabled: true });
  await expect(operation("site", async () => true)).rejects.toThrow(/维护/);
  await expect(
    command("restore", { id, password: "wrong" }),
  ).rejects.toMatchObject({ status: 403 });
  const real = storage.check;
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const probe = vi.spyOn(storage, "check").mockImplementation((db) => {
    if (config().state.active) throw Error("simulated live probe failure");
    real(db);
  });
  try {
    await expect(command("restore", { id, password })).rejects.toMatchObject({
      code: "ROLLED_BACK",
    });
    const record = JSON.parse(log.mock.calls[0][0]);
    expect(record).toMatchObject({
      module: "recovery",
      event: "activation_failed",
      status: 500,
      phase: "connection",
      code: "CHECK_FAILED",
    });
    expect(JSON.stringify(record)).not.toContain(password);
  } finally {
    log.mockRestore();
    probe.mockRestore();
  }
  expect(config().file).toBe(original);
  expect(current(token)?.userId).toBe(user);
  writeFileSync(path.join(root, "backups", id, "manifest.json"), "{}");
  await expect(command("restore", { id, password })).rejects.toMatchObject({
    code: "INVALID_BACKUP",
  });
  expect(config().state.maintenance).toBe(true);
  await command("maintenance", { enabled: false });
});
it("switches databases, preserves current credentials, revokes restored tokens and can roll back using the safety backup", async () => {
  create(user, { title: "before" });
  manage(user, { action: "create", name: "fixture" });
  await command("create");
  const id = (await overview()).list[0].id;
  const previous = token;
  const next = randomToken();
  await changePassword({ currentPassword: password, newPassword: next });
  token = await login({ username, password: next });
  create(user, { title: "after" });
  await command("maintenance", { enabled: true });
  await command("restore", { id, password: next });
  const active = config();
  expect(active.file).not.toBe(original);
  expect(active.state.maintenance).toBe(false);
  expect(current(token)).toBeUndefined();
  expect(current(previous)).toBeUndefined();
  expect(storage.database().select().from(agents).get()).toMatchObject({
    tokenHash: null,
    enabled: false,
  });
  const titles = () =>
    storage
      .database()
      .select()
      .from(posts)
      .all()
      .map((p) => p.title);
  expect(titles()).toEqual(["before"]);
  await maintain("db:prepare");
  await expect(login({ username, password })).rejects.toMatchObject({
    status: 401,
  });
  token = await login({ username, password: next });
  await command("maintenance", { enabled: true });
  await command("restore", {
    id: active.state.lastRestore!.safety,
    password: next,
  });
  expect(titles()).toEqual(["before", "after"]);
  expect(config().file).not.toBe(active.file);
});
