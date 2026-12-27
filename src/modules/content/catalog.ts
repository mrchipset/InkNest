import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { config } from "@/core/config";
import { database } from "@/core/database";
import {
  posts,
  postCategories,
  postTags,
  categories,
  tags,
} from "@/core/database/schema";
import { visible, publishDue } from "./repository";
import { blocks, flatten, type ContentBlock } from "../editor/blocks";
import { z } from "zod";

export function plain(b: ContentBlock): string {
  const c = b.content;
  if (typeof c === "string") return c;
  if (!c) return b.props?.caption ?? "";
  if (!Array.isArray(c))
    return c.rows
      .map((row) =>
        row.cells
          .map((cell) =>
            plain({
              type: "paragraph",
              content: Array.isArray(cell) ? cell : cell.content,
            }),
          )
          .join(" "),
      )
      .join(" ");
  return c
    .map((i) =>
      i.type === "text" ? i.text : i.content.map((s) => s.text).join(""),
    )
    .join("");
}
export function readingMinutes(rows: ContentBlock[]) {
  const text = flatten(rows).map(plain).join(" ");
  return Math.max(
    1,
    Math.ceil(
      (text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu)
        ?.length ?? 0) / 300,
    ),
  );
}
export function dateLabel(time: number, formatter = siteDates()) {
  return formatter.format(time);
}
function siteDates() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: config().SITE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}
function supportedBody(record: { schema: number; body: ContentBlock[] }) {
  if (record.schema !== 1 && record.schema !== 2) return [];
  return blocks.safeParse(record.body).data ?? [];
}
export type Topic = { slug: string; name: string; count: number };
export function catalog() {
  publishDue();
  const db = database();
  const entries = db
    .select({
      publicId: posts.publicId,
      id: posts.id,
      title: posts.title,
      when: posts.publishedAt,
    })
    .from(posts)
    .where(visible(false))
    .orderBy(desc(posts.publishedAt), desc(posts.publicId))
    .all();
  const dates = siteDates();
  const rows = entries.map((e) => ({
    ...e,
    date: dateLabel(e.when!, dates),
    categories: [] as Topic[],
    tags: [] as Topic[],
  }));
  const byId = new Map(rows.map((e) => [e.id, e]));
  function topics(kind: "categories" | "tags") {
    const term = kind === "categories" ? categories : tags;
    const join = kind === "categories" ? postCategories : postTags;
    const id =
      kind === "categories" ? postCategories.categoryId : postTags.tagId;
    const links = db
      .select({ name: term.name, slug: term.slug, id: join.postId })
      .from(term)
      .innerJoin(join, eq(id, term.id))
      .innerJoin(posts, eq(posts.id, join.postId))
      .where(visible(false))
      .orderBy(term.name)
      .all();
    const result = new Map<string, Topic>();
    for (const { slug, name, id } of links) {
      const entry = byId.get(id);
      if (!entry) continue;
      const topic = result.get(slug) ?? { name, slug, count: 0 };
      topic.count++;
      result.set(slug, topic);
      entry[kind].push(topic);
    }
    return [...result.values()].sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh"),
    );
  }
  return { rows, categories: topics("categories"), tags: topics("tags") };
}
export type Entry = ReturnType<typeof catalog>["rows"][number];
export function paginate(entries: Entry[], input: unknown) {
  const total = entries.length,
    limit = 10,
    pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(
    pages,
    z.coerce.number().int().positive().catch(1).parse(input),
  );
  const group = entries.slice((page - 1) * limit, page * limit);
  const data = group.length
    ? database()
        .select({
          id: posts.id,
          excerpt: posts.excerpt,
          body: posts.contentJson,
          schema: posts.contentSchemaVersion,
        })
        .from(posts)
        .where(
          and(
            visible(false),
            inArray(
              posts.id,
              group.map((e) => e.id),
            ),
          ),
        )
        .all()
    : [];
  const rows = group.flatMap((e) => {
    const record = data.find((r) => r.id === e.id);
    if (!record) return [];
    const parsed = supportedBody(record);
    const body = flatten(parsed);
    const blurb =
      record.excerpt ||
      body
        .filter((b) => b.type === "paragraph")
        .map(plain)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    return [
      {
        ...e,
        blurb: blurb.length > 105 ? blurb.slice(0, 105) + "…" : blurb,
        minutes: readingMinutes(parsed),
      },
    ];
  });
  return { rows, page, pages, total };
}
export function search(entries: Entry[], query: string) {
  const needle = query.toLowerCase();
  const hits = new Set<string>();
  const records = database()
    .select({
      id: posts.id,
      title: posts.title,
      excerpt: posts.excerpt,
      body: posts.contentJson,
      schema: posts.contentSchemaVersion,
    })
    .from(posts)
    .where(visible(false))
    .all();
  for (const record of records) {
    if (
      [record.title, record.excerpt].some((s) =>
        s.toLowerCase().includes(needle),
      ) ||
      flatten(supportedBody(record)).some((b) =>
        plain(b).toLowerCase().includes(needle),
      )
    )
      hits.add(record.id);
  }
  return entries.filter((e) => hits.has(e.id));
}
