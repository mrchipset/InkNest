import "server-only";
import { and, eq, isNull, desc } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/core/database";
import { agentDrafts as drafts, agents, posts } from "@/core/database/schema";
import { Failure } from "@/core/http";
import { version } from "../content/model";
import { audit } from "./identity";

export function pending(ownerId?: string, postId?: string) {
  return database()
    .select({
      id: posts.id,
      title: posts.title,
      version: posts.version,
      writer: agents.name,
      agentId: agents.id,
    })
    .from(drafts)
    .innerJoin(posts, eq(posts.id, drafts.postId))
    .innerJoin(agents, eq(agents.id, drafts.agentId))
    .where(
      and(
        ownerId ? eq(agents.ownerId, ownerId) : undefined,
        postId ? eq(posts.id, postId) : undefined,
        eq(posts.version, drafts.version),
        isNull(drafts.claimedAt),
        isNull(posts.deletedAt),
        eq(posts.status, "draft"),
        eq(posts.type, "post"),
        eq(posts.visibility, "private"),
      ),
    )
    .orderBy(desc(posts.updatedAt))
    .all();
}
export function claim(ownerId: string, id: string, input: unknown) {
  const expected = version.parse(input).version;
  return database().transaction(
    (tx) => {
      const row = pending(ownerId, z.uuid().parse(id))[0];
      if (!row || row.version !== expected)
        throw new Failure(
          409,
          "STALE_REVIEW",
          "草稿已修改或已接管，请刷新后重新确认",
        );
      tx.update(drafts)
        .set({ claimedAt: Date.now(), markdown: "" })
        .where(eq(drafts.postId, id))
        .run();
      audit(row.agentId, "owner.claim", 200, id);
      return { id, version: row.version };
    },
    { behavior: "immediate" },
  );
}
