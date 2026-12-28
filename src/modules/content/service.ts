import "server-only";
import { pending } from "../agent/review";
import { z } from "zod";
import { config } from "@/core/config";
import { Failure } from "@/core/http";
import * as repo from "./repository";
import {
  draft,
  edit,
  numberId,
  paging,
  contentPath,
  validPageSlug,
  term,
  version,
  blocks,
  type Kind,
} from "./model";

import { legacy, type ContentBlock } from "../editor/blocks";
function validateBlocks(rows?: ContentBlock[], schema?: number) {
  if (
    rows === undefined
      ? schema !== undefined
      : (schema ?? 1) === 1 && !legacy(rows)
  )
    throw new Failure(422, "INVALID_BLOCKS", "块格式与版本不匹配");
}
function readable(rows: ContentBlock[], schema: number) {
  const parsed = blocks.safeParse(rows);
  if ((schema === 1 || schema === 2) && parsed.success)
    return { contentJson: parsed.data, unsupported: false };
  const placeholder: ContentBlock = {
    type: "paragraph",
    content: "此版本暂不支持显示该内容。",
  };
  return { contentJson: [placeholder], unsupported: true };
}
function unsupported() {
  return new Failure(
    409,
    "UNSUPPORTED_SCHEMA",
    "当前版本无法编辑此正文，已保留原始数据",
  );
}
function address(row: { type: string; slug: string; publicId: number }) {
  return config().APP_URL + contentPath(row);
}
function validatePageOptions(
  type: string,
  data: { pageNav?: boolean; pageTemplate?: string },
) {
  if (
    type !== "page" &&
    (data.pageNav !== undefined || data.pageTemplate !== undefined)
  )
    throw new Failure(422, "PAGE_ONLY", "只有独立页面可以配置页面导航和模板");
}
function validateNote(type: string, visibility: string) {
  if (type === "note" && visibility !== "private")
    throw new Failure(422, "PRIVATE_NOTE", "笔记仅限私密");
}
export function adminPost(id: string) {
  const row = repo.find(z.uuid().parse(id));
  if (row.deletedAt !== null) throw repo.missing();
  const links = repo.relations(id);
  return {
    ...row,
    ...links,
    ...readable(row.contentJson, row.contentSchemaVersion),
    canonicalUrl: address(row),
    categoryIds: links.categories.map((c) => c.id),
    tagIds: links.tags.map((t) => t.id),
  };
}
export function create(authorId: string, input: unknown) {
  const { categoryIds, tagIds, status, ...data } = draft.parse(input);
  validateBlocks(data.contentJson, data.contentSchemaVersion);
  validatePageOptions(data.type, data);
  validateNote(data.type, data.visibility ?? "private");
  const now = Date.now(),
    id = crypto.randomUUID();
  repo.create(
    {
      slug: "",
      excerpt: "",
      contentJson: [],
      ...data,
      id,
      authorId,
      status: status ?? "draft",
      createdAt: now,
      updatedAt: now,
    },
    { categoryIds, tagIds },
  );
  return adminPost(id);
}
export function modify(id: string, action: string, input: unknown) {
  const row = repo.find(z.uuid().parse(id));
  if ((row.deletedAt !== null) !== (action === "restore")) throw repo.missing();
  if (
    !["delete", "unpublish"].includes(action) &&
    readable(row.contentJson, row.contentSchemaVersion).unsupported
  )
    throw unsupported();
  if (["publish", "schedule"].includes(action) && pending(undefined, id).length)
    throw new Failure(409, "REVIEW_REQUIRED", "请先接管 Agent 草稿");
  if (row.type === "note" && ["publish", "schedule"].includes(action))
    throw new Failure(422, "PRIVATE_NOTE", "知识库笔记不能发布或定时发布");
  if (action === "edit") {
    const { version: v, categoryIds, tagIds, ...changes } = edit.parse(input);
    validateBlocks(changes.contentJson, changes.contentSchemaVersion);
    if (changes.contentJson && changes.contentSchemaVersion === undefined)
      changes.contentSchemaVersion = 1;
    validatePageOptions(row.type, changes);
    validateNote(row.type, changes.visibility ?? row.visibility);
    repo.update(row, v, changes, { categoryIds, tagIds });
  } else {
    const now = Date.now();
    if (action === "schedule") {
      const data = version
        .extend({ scheduledAt: z.int().gt(now).max(8640000000000000) })
        .parse(input);
      repo.update(row, data.version, {
        status: "scheduled",
        scheduledAt: data.scheduledAt,
        publishedAt: null,
      });
    } else {
      const v = version.parse(input).version;
      switch (action) {
        case "publish":
          repo.update(row, v, {
            status: "published",
            publishedAt: row.publishedAt ?? now,
            scheduledAt: null,
          });
          break;
        case "delete":
          repo.update(row, v, {
            deletedAt: now,
            status: "archived",
            scheduledAt: null,
          });
          return { id, version: v + 1 };
        case "restore":
        case "unpublish":
          repo.update(row, v, {
            deletedAt: null,
            status: "draft",
            scheduledAt: null,
            publishedAt: null,
          });
          break;
        default:
          throw repo.missing();
      }
    }
  }
  return adminPost(id);
}
export function browse(input: unknown, scope: "admin" | "trash" | "public") {
  const query = paging.parse(input);
  const { rows, meta } = repo.list(query, scope);
  return {
    data: rows.map((row) => ({ ...row, canonicalUrl: address(row) })),
    meta,
  };
}
export function readPage(name: string) {
  if (!validPageSlug(name)) return;
  const owner = repo.pageOwner(name);
  if (owner) return readPublic(String(owner.publicId));
}
export function readPublic(value: string, publicOnly = false) {
  const id = numberId.safeParse(value);
  if (!id.success) return;
  const row = repo.published(id.data, publicOnly);
  if (!row) return;
  const {
    id: uuid,
    publicId,
    title,
    slug,
    type,
    excerpt,
    contentJson,
    contentSchemaVersion,
    seoTitle,
    seoDescription,
    publishedAt,
    visibility,
    allowComments,
  } = row;
  return {
    id: uuid,
    publicId,
    title,
    slug,
    type,
    excerpt,
    contentJson: readable(contentJson, contentSchemaVersion).contentJson,
    contentSchemaVersion,
    seoTitle,
    seoDescription,
    publishedAt,
    visibility,
    allowComments,
    pageTemplate: type === "page" ? row.pageTemplate : undefined,
    canonicalUrl: address(row),
    ...repo.relations(uuid),
    updatedAt: row.updatedAt,
  };
}
export const terms = repo.terms;
export function taxonomy(
  kind: Kind,
  method: string,
  id?: string,
  input?: unknown,
) {
  if (id) z.uuid().parse(id);
  if (method === "GET") {
    const rows = repo.terms(kind);
    if (!id) return rows;
    const row = rows.find((r) => r.id === id);
    if (!row) throw repo.missing();
    return row;
  }
  if (method === "POST" && !id)
    return repo.writeTerm(kind, crypto.randomUUID(), term.parse(input), true);
  if (method === "DELETE" && id) return repo.writeTerm(kind, id, null);
  if (method === "PATCH" && id) {
    const old = repo.terms(kind).find((r) => r.id === id);
    if (!old) throw repo.missing();
    const { name, slug } = old;
    return repo.writeTerm(
      kind,
      id,
      term.parse({ name, slug, ...term.partial().parse(input) }),
    );
  }
  throw repo.missing();
}
export { missing } from "./repository";

export function history(id: string, key?: string) {
  adminPost(id);
  if (!key) return repo.history(id);
  const r = repo.revision(id, z.uuid().parse(key));
  return { ...r, ...readable(r.contentJson, r.contentSchemaVersion) };
}
export function restore(id: string, key: string, input: unknown) {
  const row = adminPost(id);
  const { title, excerpt, contentJson, contentSchemaVersion } = repo.revision(
    id,
    z.uuid().parse(key),
  );
  if (
    row.unsupported ||
    readable(contentJson, contentSchemaVersion).unsupported
  )
    throw unsupported();
  repo.update(row, version.parse(input).version, {
    title,
    excerpt,
    contentJson: readable(contentJson, contentSchemaVersion).contentJson,
    contentSchemaVersion,
    status: "draft",
    publishedAt: null,
    scheduledAt: null,
  });
  return adminPost(id);
}
