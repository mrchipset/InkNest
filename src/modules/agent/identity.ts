import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { eq, and, desc, sql } from "drizzle-orm";
import { database } from "@/core/database";
import { agents, agentEvents } from "@/core/database/schema";
import { Failure } from "@/core/http";

export const policy = z.strictObject({
  name: z.string().trim().min(1).max(60),
  canUpload: z.boolean().default(true),
  draftLimit: z.int().min(0).max(1000).default(20),
  uploadMiB: z.int().min(0).max(10240).default(100),
});
const days = z.int().min(1).max(365).default(90);
const command = z.discriminatedUnion("action", [
  policy.extend({ action: z.literal("create"), days }),
  policy.required().extend({ action: z.literal("configure"), id: z.uuid() }),
  z.strictObject({ action: z.literal("rotate"), id: z.uuid(), days }),
  z.strictObject({ action: z.literal("revoke"), id: z.uuid() }),
  z.strictObject({
    action: z.literal("enable"),
    id: z.uuid(),
    enabled: z.boolean(),
  }),
]);
export type Agent = typeof agents.$inferSelect;
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);
export function audit(
  agentId: string,
  action: string,
  status = 200,
  resource?: string,
) {
  const db = database();
  db.insert(agentEvents)
    .values({ agentId, action, status, resource, createdAt: Date.now() })
    .run();
  db.run(
    sql`DELETE FROM agent_events WHERE id <= (SELECT max(id)-10000 FROM agent_events)`,
  );
}
export function manage(ownerId: string, input: unknown) {
  const c = command.parse(input),
    now = Date.now();
  return database().transaction((tx) => {
    const id = c.action === "create" ? crypto.randomUUID() : c.id;
    const match = and(eq(agents.id, id), eq(agents.ownerId, ownerId));
    if (
      c.action !== "create" &&
      !tx.select({ id: agents.id }).from(agents).where(match).get()
    )
      throw new Failure(404, "NOT_FOUND", "Agent 不存在");
    let token: string | undefined;
    if (c.action === "create" || c.action === "rotate") {
      token = "ink_writer_" + randomBytes(32).toString("base64url");
      const secret = {
        tokenHash: hash(token),
        expiresAt: now + c.days * 86400000,
      };
      if (c.action === "create")
        tx.insert(agents)
          .values({
            id,
            ownerId,
            name: c.name,
            createdAt: now,
            canUpload: c.canUpload,
            draftLimit: c.draftLimit,
            uploadMiB: c.uploadMiB,
            ...secret,
          })
          .run();
      else tx.update(agents).set(secret).where(match).run();
    } else if (c.action === "configure") {
      tx.update(agents)
        .set({
          name: c.name,
          canUpload: c.canUpload,
          draftLimit: c.draftLimit,
          uploadMiB: c.uploadMiB,
        })
        .where(match)
        .run();
    } else if (c.action === "revoke")
      tx.update(agents).set({ tokenHash: null }).where(match).run();
    else tx.update(agents).set({ enabled: c.enabled }).where(match).run();
    audit(
      id,
      "owner." + (c.action === "enable" && !c.enabled ? "disable" : c.action),
    );
    return { id, token };
  });
}
export function dashboard(ownerId: string) {
  const db = database();
  const writers = db
    .select()
    .from(agents)
    .where(eq(agents.ownerId, ownerId))
    .orderBy(desc(agents.createdAt))
    .all()
    .map(({ tokenHash, usageDay, ...a }) => ({
      ...a,
      revoked: !tokenHash,
      ...(usageDay === today() ? {} : { draftsUsed: 0, bytesUsed: 0 }),
    }));
  const events = db
    .select({
      id: agentEvents.id,
      name: agents.name,
      action: agentEvents.action,
      status: agentEvents.status,
      resource: agentEvents.resource,
      createdAt: agentEvents.createdAt,
    })
    .from(agentEvents)
    .innerJoin(agents, eq(agentEvents.agentId, agents.id))
    .where(eq(agents.ownerId, ownerId))
    .orderBy(desc(agentEvents.id))
    .limit(100)
    .all();
  return { writers, events, now: Date.now() };
}
const denied = () =>
  new Failure(401, "INVALID_TOKEN", "Agent 凭据无效或已过期");
export function identify(header: string | null) {
  const token = /^Bearer (ink_writer_[A-Za-z0-9_-]{43})$/.exec(
    header ?? "",
  )?.[1];
  if (!token) throw denied();
  const db = database();
  const a = db
    .select()
    .from(agents)
    .where(eq(agents.tokenHash, hash(token)))
    .get();
  if (!a || !a.enabled || a.expiresAt <= Date.now()) throw denied();
  db.update(agents)
    .set({ lastUsedAt: Date.now() })
    .where(eq(agents.id, a.id))
    .run();
  return a;
}
// Re-check after asynchronous request parsing and image processing.
export function active(a: Agent) {
  const row = database().select().from(agents).where(eq(agents.id, a.id)).get();
  if (
    !row?.enabled ||
    !row.tokenHash ||
    a.tokenHash !== row.tokenHash ||
    row.expiresAt <= Date.now()
  )
    throw denied();
  return row;
}
export function requireUpload(a: Agent) {
  if (!a.canUpload)
    throw new Failure(403, "UPLOAD_DISABLED", "此 Agent 无上传权限");
}
// Called inside the same write transaction as the new draft or media record.
export function charge(a: Agent, bytes?: number) {
  const row = active(a);
  if (bytes !== undefined) requireUpload(row);
  const day = today(),
    reset = row.usageDay !== day;
  const draftsUsed =
    (reset ? 0 : row.draftsUsed) + (bytes === undefined ? 1 : 0);
  const bytesUsed = (reset ? 0 : row.bytesUsed) + (bytes ?? 0);
  if (
    bytes === undefined
      ? draftsUsed > row.draftLimit
      : bytesUsed > row.uploadMiB * 1048576
  )
    throw new Failure(429, "DAILY_LIMIT", "Agent 今日额度已用完（UTC）");
  database()
    .update(agents)
    .set({ usageDay: day, draftsUsed, bytesUsed })
    .where(eq(agents.id, row.id))
    .run();
}
