import "server-only";
import {
  and,
  eq,
  gte,
  isNull,
  lte,
  or,
  sql,
  desc,
  count,
  countDistinct,
} from "drizzle-orm";
import { z } from "zod";
import { database } from "@/core/database";
import { config } from "@/core/config";
import { analyticsEvents as e, posts } from "@/core/database/schema";
import { discoverable } from "../content/repository";
import { contentPath } from "../content/model";
import { dayOf, shift, preferences, cleanup } from "./events";

export const range = z.coerce
  .number()
  .int()
  .refine((n) => [7, 30, 90, 365].includes(n))
  .default(7);
export function report(input: unknown, now = Date.now()) {
  const days = range.parse(input);
  const today = dayOf(now),
    prefs = preferences();
  if (prefs.cleanedDay !== today) cleanup(today, prefs);
  const db = database();
  const start = shift(today, 1 - days);
  const scope = and(
    gte(e.day, start),
    lte(e.day, today),
    or(isNull(e.postId), discoverable()),
  );
  const reader = eq(e.audience, "reader"),
    agent = eq(e.audience, "agent"),
    crawler = eq(e.audience, "crawler");
  const total = (condition: ReturnType<typeof eq>) =>
    sql<number>`count(*) filter (where ${condition})`;
  const series = db
    .select({
      day: e.day,
      pv: total(reader),
      uv: countDistinct(e.visitor),
      agents: total(agent),
      crawlers: total(crawler),
      markdown: total(eq(e.kind, "markdown")),
      index: total(eq(e.kind, "index")),
      unknown: total(eq(e.audience, "unknown")),
    })
    .from(e)
    .leftJoin(posts, eq(posts.id, e.postId))
    .where(scope)
    .groupBy(e.day)
    .all();
  const byDay = new Map(series.map((r) => [r.day, r]));
  const empty = {
    pv: 0,
    uv: 0,
    agents: 0,
    crawlers: 0,
    markdown: 0,
    index: 0,
    unknown: 0,
  };
  const totals = { ...empty };
  const trends = Array.from({ length: days }, (_, i) => {
    const day = shift(start, i),
      row = byDay.get(day) ?? { day, ...empty };
    for (const key of Object.keys(totals) as (keyof typeof totals)[])
      totals[key] += row[key];
    return row;
  });
  function top(who: typeof reader) {
    return db
      .select({
        publicId: posts.publicId,
        type: posts.type,
        slug: posts.slug,
        title: posts.title,
        hits: count(),
      })
      .from(e)
      .innerJoin(posts, eq(posts.id, e.postId))
      .where(and(scope, who))
      .groupBy(posts.id)
      .orderBy(desc(count()), posts.publicId)
      .limit(10)
      .all()
      .map((row) => ({ ...row, path: contentPath(row) }));
  }
  function groups(
    field: typeof e.source | typeof e.device | typeof e.client,
    filter: ReturnType<typeof or>,
  ) {
    return db
      .select({ name: field, hits: count() })
      .from(e)
      .leftJoin(posts, eq(posts.id, e.postId))
      .where(and(scope, filter))
      .groupBy(field)
      .orderBy(desc(count()), field)
      .limit(10)
      .all();
  }
  return {
    overview: {
      days,
      today: trends.at(-1)!,
      totals,
      timeZone: config().SITE_TIMEZONE,
      enabled: prefs.enabled,
      retentionDays: prefs.retentionDays,
    },
    trends,
    topPosts: top(reader),
    agentPosts: top(agent),
    sources: groups(e.source, reader),
    devices: groups(e.device, reader),
    clients: groups(e.client, or(agent, crawler)),
  };
}
