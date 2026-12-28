import "server-only";
import { recoveryState } from "@/core/recovery";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { and, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { config } from "@/core/config";
import { database } from "@/core/database";
import {
  analyticsEvents as events,
  analyticsSettings as settings,
  posts,
} from "@/core/database/schema";
import { discoverable } from "../content/repository";
import { contentPath } from "../content/model";

export const policy = z.strictObject({
  enabled: z.boolean(),
  retentionDays: z.int().min(1).max(365),
});
export function preferences() {
  return (
    database().select().from(settings).where(eq(settings.id, 1)).get() ?? {
      id: 1,
      enabled: true,
      retentionDays: 90,
      cleanedDay: "",
    }
  );
}
export function dayOf(time = Date.now()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: config().SITE_TIMEZONE,
  }).format(time);
}
export function shift(day: string, delta: number) {
  return new Date(Date.parse(day + "T00:00:00Z") + delta * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function cleanup(today = dayOf(), prefs = preferences()) {
  const db = database();
  return db.transaction((tx) => {
    const count = tx
      .delete(events)
      .where(lt(events.day, shift(today, 1 - prefs.retentionDays)))
      .run().changes;
    tx.insert(settings)
      .values({ ...prefs, cleanedDay: today })
      .onConflictDoUpdate({ target: settings.id, set: { cleanedDay: today } })
      .run();
    return count;
  });
}
export function configure(input: unknown) {
  const next = policy.parse(input);
  const db = database();
  db.insert(settings)
    .values({ id: 1, ...next, cleanedDay: "" })
    .onConflictDoUpdate({
      target: settings.id,
      set: { ...next, cleanedDay: "" },
    })
    .run();
  return next;
}

const patterns = [
  [/ChatGPT-User|GPTBot|OAI-SearchBot/i, "OpenAI"],
  [/ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai/i, "Anthropic"],
  [/Perplexity(Bot|-User)/i, "Perplexity"],
  [/AmazonBuyForMe/i, "Amazon"],
  [/Google-CloudVertexBot|Google-Extended|Gemini-Deep-Research/i, "Google AI"],
  [/Doubao-Search/i, "ByteDance"],
  [/cohere-ai|cohere-training-data-crawler/i, "Cohere"],
] as const;
export function classify(ua: string) {
  const agent = patterns.find(([re]) => re.test(ua));
  if (agent) return { audience: "agent", client: agent[1] } as const;
  const bot = ua.match(
    /Googlebot|Bingbot|Baiduspider|YandexBot|DuckDuckBot|Applebot|Sogou|360Spider/i,
  );
  if (
    bot ||
    /bot\b|spider|crawler|slurp|headless|lighthouse|facebookexternalhit|preview/i.test(
      ua,
    )
  )
    return {
      audience: "crawler",
      client: bot?.[0].toLowerCase() ?? "其他爬虫",
    } as const;
  return { audience: "unknown", client: null } as const;
}
export function excluded(h: Headers) {
  return (
    h.get("dnt") === "1" ||
    h.get("sec-gpc") === "1" ||
    /(?:^|;\s*)cms_session=/.test(h.get("cookie") ?? "") ||
    h.has("next-router-prefetch") ||
    /prefetch|prerender/i.test(
      (h.get("purpose") ?? "") + " " + (h.get("sec-purpose") ?? ""),
    )
  );
}
function source(value: string) {
  try {
    const url = new URL(value);
    const name = url.hostname.replace(/\.$/, "");
    if (
      !/^https?:$/.test(url.protocol) ||
      name === new URL(config().APP_URL).hostname ||
      !name.includes(".") ||
      isIP(name) ||
      name.length > 253 ||
      !/^[a-z0-9.-]+$/i.test(name)
    )
      return null;
    return name;
  } catch {
    return null;
  }
}
export const target = z.union([
  z.int().positive(),
  z.enum(["/", "/archives", "/tags", "/categories", "/search", "/series"]),
]);
export const beacon = z.strictObject({
  target,
  visitor: z.uuid(),
  referrer: z.string().max(300).optional(),
});
type Target = z.infer<typeof target>;
type Hit = {
  kind: "html" | "markdown" | "index";
  target: Target;
  headers: Headers;
  visitor?: string;
  referrer?: string;
};
export function record(hit: Hit, now = Date.now()) {
  if (recoveryState().maintenance) return;
  if (excluded(hit.headers)) return;
  const prefs = preferences(),
    day = dayOf(now);
  if (prefs.cleanedDay !== day) cleanup(day, prefs);
  if (!prefs.enabled) return;
  const ua = (hit.headers.get("user-agent") ?? "").slice(0, 1024);
  const identified = classify(ua);
  const reader = hit.kind === "html" && !!hit.visitor;
  if (reader && identified.audience !== "unknown") return;
  if (!reader && hit.kind === "html" && identified.audience === "unknown")
    return;
  const db = database();
  const row =
    typeof hit.target === "number"
      ? db
          .select({
            id: posts.id,
            publicId: posts.publicId,
            slug: posts.slug,
            type: posts.type,
          })
          .from(posts)
          .where(and(discoverable(), eq(posts.publicId, hit.target)))
          .get()
      : undefined;
  if (typeof hit.target === "number" && !row) return;
  const page =
    hit.kind === "index"
      ? "/llms.txt"
      : row
        ? contentPath(row)
        : String(hit.target);
  const visitor = reader
    ? createHmac("sha256", config().APP_SECRET)
        .update("analytics:" + day + ":" + hit.visitor)
        .digest("hex")
    : null;
  if (
    visitor &&
    db
      .select({ id: events.id })
      .from(events)
      .where(
        and(
          eq(events.visitor, visitor),
          eq(events.page, page),
          gte(events.createdAt, now - 10000),
        ),
      )
      .limit(1)
      .get()
  )
    return;
  const device = /ipad|tablet|android(?!.*mobile)/i.test(ua)
    ? "平板"
    : /mobile|iphone|android/i.test(ua)
      ? "手机"
      : "桌面";
  db.insert(events)
    .values({
      createdAt: now,
      day,
      kind: hit.kind,
      page,
      postId: row?.id,
      visitor,
      source: reader ? source(hit.referrer ?? "") : null,
      device: reader ? device : null,
      audience: reader ? "reader" : identified.audience,
      client: identified.client,
    })
    .run();
}
