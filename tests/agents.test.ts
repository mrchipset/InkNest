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
