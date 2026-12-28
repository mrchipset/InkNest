import "server-only";
import { database } from "@/core/database";
import { posts } from "@/core/database/schema";
import { contentPath, pathFor } from "./model";
import { and, eq, isNull, asc, lte } from "drizzle-orm";
import { publishDue } from "./repository";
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
    .orderBy(asc(posts.publicId))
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
    .orderBy(asc(posts.publicId))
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
