import "server-only";
import { sql } from "drizzle-orm";
import { Failure } from "@/core/http";
import { z } from "zod";
import { database } from "@/core/database";
import { posts } from "@/core/database/schema";
import { contentPath, pathFor } from "./model";
import { and, eq, isNull, asc, lte } from "drizzle-orm";
import { publishDue } from "./repository";
const position = sql`coalesce(nullif(${posts.pageOrder},0),2147483647)`;
export function listPages() {
  publishDue();
  return database()
    .select({
      id: posts.id,
      publicId: posts.publicId,
      title: posts.title,
      status: posts.status,
      visibility: posts.visibility,
      slug: posts.slug,
      version: posts.version,
      pageNav: posts.pageNav,
    })
    .from(posts)
    .where(and(eq(posts.type, "page"), isNull(posts.deletedAt)))
    .orderBy(position, asc(posts.publicId))
    .all();
}
type MenuItem = { label: string; href: string };
export function pageMenu(manual: MenuItem[]) {
  publishDue();
  const pages = database()
    .select({
      type: posts.type,
      slug: posts.slug,
      title: posts.title,
      publicId: posts.publicId,
    })
    .from(posts)
    .where(
      and(
        eq(posts.type, "page"),
        eq(posts.pageNav, true),
        eq(posts.visibility, "public"),
        eq(posts.status, "published"),
        lte(posts.publishedAt, Date.now()),
        isNull(posts.deletedAt),
      ),
    )
    .orderBy(position, asc(posts.publicId))
    .all();
  const menu = manual.slice();
  for (const p of pages) {
    const href = contentPath(p);
    const matches = menu.find((m) =>
      [href, pathFor(p.publicId).slice(0, -1)].includes(
        m.href.replace(/\/$/, ""),
      ),
    );
    if (matches) continue;
    menu.push({ href, label: Array.from(p.title).slice(0, 16).join("") });
  }
  return menu;
}
export function reorderPages(input: unknown) {
  const ids = z.array(z.uuid()).refine((v) => new Set(v).size === v.length);
  const { previous, order } = z
    .strictObject({ previous: ids, order: ids })
    .parse(input);
  const sqlite = database().$client;
  return sqlite
    .transaction(() => {
      const current = listPages().map((p) => p.id);
      const set = new Set(current);
      if (
        current.length !== previous.length ||
        current.some((id, i) => id !== previous[i])
      )
        throw new Failure(
          409,
          "PAGE_ORDER_CHANGED",
          "页面列表已变化，请刷新后重试",
        );
      if (order.length !== current.length || order.some((id) => !set.has(id)))
        throw new Failure(422, "INVALID_ORDER", "页面列表不完整");
      const update = sqlite.prepare(
        "UPDATE posts SET page_order=? WHERE id=? AND type='page' AND page_order<>?",
      );
      order.forEach((id, i) => update.run(i + 1, id, i + 1));
      return { ok: true };
    })
    .immediate();
}
