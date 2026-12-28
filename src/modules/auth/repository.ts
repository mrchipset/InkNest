import "server-only";
import { recoveryState } from "@/core/recovery";
import { and, eq, gt, lte, desc } from "drizzle-orm";
import { database } from "@/core/database";
import { users, sessions } from "@/core/database/schema";

export const owner = () => database().select().from(users).get();
export const insertOwner = (row: typeof users.$inferInsert) =>
  database().insert(users).values(row).onConflictDoNothing().run().changes;

export function addSession(row: typeof sessions.$inferInsert, hash: string) {
  return database().transaction(
    (tx) => {
      tx.delete(sessions).where(lte(sessions.expiresAt, Date.now())).run();
      if (!tx.select().from(users).where(eq(users.passwordHash, hash)).get())
        return false;
      tx.insert(sessions).values(row).run();
      return true;
    },
    { behavior: "immediate" },
  );
}
export function activeSession(tokenHash: string) {
  const now = Date.now();
  const row = database()
    .select({
      id: sessions.id,
      userId: users.id,
      username: users.username,
      lastSeen: sessions.lastSeenAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .get();
  if (row && now - row.lastSeen > 60000 && !recoveryState().maintenance)
    database()
      .update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, row.id))
      .run();
  return row;
}
export function list(userId: string) {
  const { id, createdAt, expiresAt, lastSeenAt } = sessions;
  return database()
    .select({ id, createdAt, expiresAt, lastSeenAt })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(expiresAt, Date.now())))
    .orderBy(desc(createdAt))
    .all();
}
export function revoke(userId: string, id: string) {
  return database()
    .delete(sessions)
    .where(and(eq(sessions.id, id), eq(sessions.userId, userId)))
    .run().changes;
}
export function changePassword(oldHash: string, passwordHash: string) {
  return database().transaction((tx) => {
    if (
      !tx
        .update(users)
        .set({ passwordHash, updatedAt: Date.now() })
        .where(eq(users.passwordHash, oldHash))
        .run().changes
    )
      return false;
    tx.delete(sessions).run();
    return true;
  });
}
