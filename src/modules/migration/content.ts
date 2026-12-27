import { and, eq, isNull } from "drizzle-orm";
import { flatten, imageId } from "../editor/blocks";
import {
  users,
  posts,
  postCategories,
  postTags,
  publicIds,
  migrationMappings,
  refs,
} from "@/core/database/schema";
import { syncImages } from "../media/repository";
import { draft, pathFor } from "../content/model";
import type { Plan } from "./plan";
import type { taxonomy } from "./taxonomy";
import { convert } from "./convert";

export function content(
  plan: Plan,
  terms: ReturnType<typeof taxonomy>,
  files: Map<string, string>,
) {
  const owner = plan.db.select({ id: users.id }).from(users).get();
  if (!owner)
    throw Error("Initialize the InkNest administrator before importing");
  const base = new URL(plan.source.site + "/");
  if (
    plan.source.postPattern !== "/archives/[cid:digital]/" ||
    plan.source.pagePattern !== "/[slug].html" ||
    base.pathname !== "/"
  )
    throw Error(
      "Unsupported Typecho permalink layout. Inspect the source before importing.",
    );
  const reserved = new Set(
    plan.db
      .select({ id: posts.publicId })
      .from(posts)
      .all()
      .map((p) => p.id),
  );
  const aliases = new Set<string>();
  const mapped = new Map(
    plan.db
      .select()
      .from(migrationMappings)
      .all()
      .filter((m) => m.legacyPath)
      .map((m) => [m.legacyPath, m.targetId]),
  );
  const routes = new Map<string, string>();
  for (const e of plan.source.entries) {
    const legacy = e.type === "page" ? "/" + e.slug + ".html" : pathFor(e.cid);
    routes.set(
      legacy.replace(/\/$/, ""),
      pathFor(plan.ids.get(e.cid)!.publicId),
    );
  }
  for (const entry of plan.source.entries) {
    const { cid, type, title, slug, created, modified } = entry;
    const { id, publicId } = plan.ids.get(cid)!;
    const warn = (msg: string) => plan.warnings.push("cid " + cid + ": " + msg);
    function resolve(raw: string) {
      if (raw.startsWith("#")) return raw;
      let link: URL;
      try {
        link = new URL(raw, base);
      } catch {
        warn("Bad URL");
        return;
      }
      if (
        !["http:", "https:", "mailto:"].includes(link.protocol) ||
        link.username ||
        link.password ||
        link.href.length > 2048
      ) {
        warn("Unsafe or oversized URL");
        return;
      }
      if (link.host !== base.host) return link.href;
      const key = link.pathname.replace(/^\/index\.php\//, "/");
      const file = files.get(key);
      if (file) return file;
      const target = routes.get(key.replace(/\/$/, ""));
      if (target) return target + link.search + link.hash;
      if (/^\/(?:usr\/uploads|archives)\//.test(key))
        warn("Unresolved internal path " + key);
      return link.href;
    }
    const contentJson = convert(entry.body, resolve, warn);
    if (plan.options.action === "verify") {
      const expected = flatten(contentJson)
        .flatMap((b) => imageId(b.props?.url) ?? [])
        .sort();
      const actual = plan.db
        .select({ mediaId: refs.mediaId })
        .from(refs)
        .where(and(eq(refs.postId, id), isNull(refs.revisionId)))
        .all()
        .map((r) => r.mediaId)
        .sort();
      if (expected.join(",") !== actual.join(","))
        plan.errors.push("Image reference mismatch: " + cid);
    }
    const prev = plan.previous("post", cid);
    const old = prev
      ? plan.db.select().from(posts).where(eq(posts.id, id)).get()
      : undefined;
    const published =
      entry.status === "publish" &&
      !entry.protected &&
      (plan.options.publish || old?.status === "published");
    const categoryIds: string[] = [],
      tagIds: string[] = [];
    for (const mid of new Set(entry.terms)) {
      const t = terms.get(mid);
      if (!t) {
        warn("Unknown term " + mid);
        continue;
      }
      (t.kind === "category" ? categoryIds : tagIds).push(t.id);
    }
    const data = draft.parse({
      type,
      title,
      slug: slug
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .slice(0, 120),
      visibility: published ? "public" : "private",
      contentSchemaVersion: 2,
      contentJson,
      categoryIds,
      tagIds,
    });
    const values = {
      title: data.title,
      slug: data.slug!,
      type,
      createdAt: created * 1000,
      updatedAt: modified * 1000,
      publishedAt: published ? created * 1000 : null,
      visibility: data.visibility!,
      status: published ? ("published" as const) : ("draft" as const),
      contentJson,
      contentSchemaVersion: 2,
    };
    let legacy: string | null =
      type === "post" ? pathFor(cid) : "/" + slug + ".html";
    if (type === "post" && publicId !== cid && reserved.has(cid)) {
      warn("Existing InkNest URL retained; use " + pathFor(publicId));
      legacy = null;
    }
    if (legacy) {
      if (
        aliases.has(legacy) ||
        (mapped.has(legacy) && mapped.get(legacy) !== id)
      )
        plan.errors.push("Duplicate legacy path " + legacy);
      aliases.add(legacy);
    }
    plan.add(
      "post",
      cid,
      id,
      { entry, contentJson, categoryIds, tagIds, published },
      (db) => {
        if (old) {
          db.update(posts)
            .set({ ...values, version: old.version + 1 })
            .where(eq(posts.id, id))
            .run();
          db.delete(postCategories).where(eq(postCategories.postId, id)).run();
          db.delete(postTags).where(eq(postTags.postId, id)).run();
        } else {
          db.insert(publicIds).values({ id: publicId }).run();
          db.insert(posts)
            .values({
              ...values,
              id,
              authorId: owner.id,
              publicId,
              excerpt: "",
            })
            .run();
        }
        for (const categoryId of categoryIds)
          db.insert(postCategories).values({ postId: id, categoryId }).run();
        for (const tagId of tagIds)
          db.insert(postTags).values({ postId: id, tagId }).run();
        syncImages(db, id, contentJson);
      },
      true,
      legacy,
    );
  }
}
