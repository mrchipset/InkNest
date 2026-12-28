import "server-only";
import { and, eq, isNull, desc } from "drizzle-orm";
import { z } from "zod";
import { database } from "@/core/database";
import { agentDrafts as drafts, posts } from "@/core/database/schema";
import { config } from "@/core/config";
import { Failure } from "@/core/http";
import { create, modify, terms, missing, adminPost } from "../content/service";
import { slug, type Kind } from "../content/model";
import { active, charge, type Agent } from "./identity";
import { toBlocks } from "./markdown";

const names = z.array(z.string().trim().min(1).max(60)).max(50);
const fields = z.strictObject({
  title: z.string().trim().min(1).max(200),
  markdown: z.string().min(1).max(100000),
  slug: slug.optional(),
  excerpt: z.string().max(500).optional(),
  categories: names.optional(),
  tags: names.optional(),
});
const patch = fields
  .partial()
  .extend({ version: z.int().positive() })
  .refine((v) => Object.keys(v).length > 1);
function resolve(kind: Kind, values?: string[]) {
  if (!values) return undefined;
  const items = terms(kind, true);
  return [
    ...new Set(
      values.map((value) => {
        const matches = items.filter((t) =>
          [t.id, t.slug, t.name].includes(value),
        );
        if (matches.length !== 1)
          throw new Failure(
            422,
            "INVALID_TERM",
            "请使用唯一且公开的分类或标签",
          );
        return matches[0].id;
      }),
    ),
  ];
}
function owned(agentId: string) {
  return and(
    eq(drafts.agentId, agentId),
    isNull(drafts.claimedAt),
    eq(posts.type, "post"),
    eq(posts.status, "draft"),
    eq(posts.visibility, "private"),
    isNull(posts.deletedAt),
    eq(posts.version, drafts.version),
  );
}
const summary = {
  id: posts.id,
  title: posts.title,
  version: posts.version,
  updatedAt: posts.updatedAt,
};
function reviewUrl(id: string) {
  return config().APP_URL + "/admin/posts/" + id;
}
export function list(a: Agent, page = 1) {
  active(a);
  return database()
    .select(summary)
    .from(drafts)
    .innerJoin(posts, eq(posts.id, drafts.postId))
    .where(owned(a.id))
    .orderBy(desc(posts.updatedAt), posts.id)
    .limit(20)
    .offset((page - 1) * 20)
    .all()
    .map((row) => ({ ...row, reviewUrl: reviewUrl(row.id) }));
}
export function get(a: Agent, id: string) {
  active(a);
  const row = database()
    .select({
      ...summary,
      slug: posts.slug,
      excerpt: posts.excerpt,
      markdown: drafts.markdown,
    })
    .from(drafts)
    .innerJoin(posts, eq(posts.id, drafts.postId))
    .where(and(owned(a.id), eq(posts.id, z.uuid().parse(id))))
    .get();
  if (!row) throw missing();
  const post = adminPost(id);
  const visible = (kind: Kind, ids: string[]) =>
    terms(kind, true)
      .filter((t) => ids.includes(t.id))
      .map((t) => t.name);
  return {
    ...row,
    reviewUrl: reviewUrl(id),
    categories: visible("categories", post.categoryIds),
    tags: visible("tags", post.tagIds),
  };
}
export function writeDraft(a: Agent, input: unknown, id?: string) {
  const data = id ? patch.parse(input) : fields.parse(input);
  const { markdown, tags, categories, ...rest } = data;
  const contentJson =
    markdown === undefined ? undefined : toBlocks(a, markdown);
  const db = database();
  return db.transaction(
    (tx) => {
      active(a);
      const changes = {
        ...rest,
        ...(contentJson ? { contentJson, contentSchemaVersion: 2 } : {}),
        categoryIds: resolve("categories", categories),
        tagIds: resolve("tags", tags),
      };
      if (!id) {
        charge(a);
        const post = create(a.ownerId, {
          ...changes,
          type: "post",
          visibility: "private",
          status: "draft",
        });
        tx.insert(drafts)
          .values({
            agentId: a.id,
            postId: post.id,
            markdown: markdown!,
            version: post.version,
          })
          .run();
        return get(a, post.id);
      }
      const previous = get(a, id);
      const updated = modify(id, "edit", changes);
      tx.update(drafts)
        .set({
          markdown: markdown ?? previous.markdown,
          version: updated.version,
        })
        .where(eq(drafts.postId, id))
        .run();
      return get(a, id);
    },
    { behavior: "immediate" },
  );
}
