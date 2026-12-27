import Database from "better-sqlite3";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Source } from "./model";

const settings = z.strictObject({
  adapter: z.literal("typecho").default("typecho"),
  sourceId: z
    .string()
    .regex(/^[a-zA-Z0-9_.:-]{1,120}$/)
    .optional(),
  database: z.string().default("typecho.sqlite"),
  uploads: z.string().default("uploads"),
  tablePrefix: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/)
    .optional(),
  sourceUrl: z.url().optional(),
});
export function inside(root: string, child: string) {
  const file = realpathSync(path.resolve(root, child)),
    relative = path.relative(realpathSync(root), file);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative))
    throw Error("Path outside migration directory");
  return file;
}
const id = z.int().positive();
const row = z.object({
  cid: id,
  type: z.string(),
  title: z.string().nullish(),
  slug: z.string().nullish(),
  body: z.string().nullish(),
  created: z.int().nonnegative(),
  modified: z.int().nonnegative(),
  authorId: z.int(),
  status: z.string(),
  locked: z.number(),
});
const term = z.object({
  mid: id,
  kind: z.enum(["category", "tag"]),
  name: z.string(),
  slug: z.string(),
  parent: z.int().nonnegative(),
});
const relation = z.object({ cid: id, mid: id });
function field(value: string, key: string) {
  // Only read length-checked string fields. Never deserialize PHP objects.
  const match = new RegExp(
    "s:" + key.length + ':"' + key + '";s:(\\d+):"([^"]*)";',
  ).exec(value);
  if (match && Buffer.byteLength(match[2]) === Number(match[1]))
    return match[2];
}
export function readTypecho(directory: string): Source {
  const root = realpathSync(directory);
  const cfg = settings.parse(
    existsSync(path.join(root, "migration.json"))
      ? JSON.parse(readFileSync(inside(root, "migration.json"), "utf8"))
      : {},
  );
  const db = new Database(inside(root, cfg.database), {
    readonly: true,
    fileMustExist: true,
  });
  try {
    db.pragma("query_only=ON");
    db.pragma("trusted_schema=OFF");
    db.exec("BEGIN");
    const names = db
      .prepare("select name from sqlite_master where type='table'")
      .pluck()
      .all()
      .map(String);
    const prefixes = names
      .filter((n) => /^[a-zA-Z_]\w*contents$/.test(n))
      .map((n) => n.slice(0, -8))
      .filter((p) =>
        ["metas", "relationships", "options"].every((s) =>
          names.includes(p + s),
        ),
      );
    const p =
      cfg.tablePrefix ?? (prefixes.length === 1 ? prefixes[0] : undefined);
    if (!p || !prefixes.includes(p))
      throw Error("Cannot determine Typecho tablePrefix");
    const opt = (key: string) =>
      String(
        db
          .prepare("SELECT value FROM " + p + "options WHERE name=? AND user=0")
          .pluck()
          .get(key) ?? "",
      );
    const url = new URL(cfg.sourceUrl ?? opt("siteUrl"));
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("Invalid sourceUrl");
    const site = url.href.replace(/\/$/, "");
    const routing = opt("routingTable");
    const pattern = (name: string, fallback: string) =>
      new RegExp(
        's:4:"' + name + '";a:\\d+:\\{s:3:"url";s:\\d+:"([^"]+)"',
      ).exec(routing)?.[1] ?? fallback;
    const result: Source = {
      tablePrefix: p,
      authors: names.includes(p + "users")
        ? z
            .array(z.object({ uid: id, name: z.string() }))
            .parse(
              db
                .prepare(
                  "SELECT uid,coalesce(screenName,name,'') AS name FROM " +
                    p +
                    "users",
                )
                .all(),
            )
        : [],
      id: cfg.sourceId ?? "typecho:" + url.host + url.pathname,
      site,
      uploads: inside(root, cfg.uploads),
      postPattern: pattern("post", "/archives/[cid:digital]/"),
      pagePattern: pattern("page", "/[slug].html"),
      entries: [],
      attachments: [],
      warnings: [],
      terms: z
        .array(term)
        .parse(
          db
            .prepare(
              "SELECT mid,type AS kind,name,slug,coalesce(parent,0) AS parent FROM " +
                p +
                "metas WHERE type IN ('category','tag') ORDER BY mid",
            )
            .all(),
        ),
    };
    if (!routing)
      result.warnings.push("Missing routingTable; using default paths");
    if (opt("rewrite") !== "1")
      result.warnings.push("Check index.php rewrite rules");
    if (names.includes(p + "comments"))
      result.warnings.push(
        "Comments excluded: " +
          db
            .prepare("SELECT count(*) FROM " + p + "comments")
            .pluck()
            .get(),
      );
    const links = new Map<number, number[]>();
    for (const { mid, cid } of z
      .array(relation)
      .parse(
        db
          .prepare(
            "SELECT cid,mid FROM " + p + "relationships ORDER BY cid,mid",
          )
          .all(),
      )) {
      const list = links.get(cid) ?? [];
      list.push(mid);
      links.set(cid, list);
    }
    for (const raw of db
      .prepare(
        "SELECT cid,type,title,slug,text AS body,created,modified,authorId,status,coalesce(length(password),0) AS locked FROM " +
          p +
          "contents ORDER BY cid",
      )
      .iterate()) {
      const { type, cid, title, slug, body, locked, ...rest } = row.parse(raw);
      if (type === "attachment") {
        const file = field(body ?? "", "path");
        if (!file) throw Error("Missing attachment path: " + cid);
        result.attachments.push({
          cid,
          path: file,
          name: field(body ?? "", "name") ?? path.basename(file),
        });
      } else if (type === "post" || type === "page") {
        result.entries.push({
          ...rest,
          cid,
          type,
          title: title || "Untitled " + cid,
          slug: slug ?? "",
          body: body ?? "",
          protected: !!locked,
          terms: links.get(cid) ?? [],
        });
      } else result.warnings.push("Unsupported content " + cid + ": " + type);
    }
    return result;
  } finally {
    db.close();
  }
}
