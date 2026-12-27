import "server-only";
import { z } from "zod";
import { database } from "@/core/database";
import { missing, publishDue } from "../content/repository";
import { adminFilter } from "./search";

export type Item = {
  id: string;
  publicId: number;
  title: string;
  type: "post" | "note" | "page";
  visibility: "private" | "unlisted" | "public";
  status: string;
  updatedAt: number;
};
const columns =
  "p.id,p.public_id AS publicId,p.title,p.type,p.status,p.visibility,p.updated_at AS updatedAt";
const db = () => database().$client;
function item(id: string) {
  const row = db()
    .prepare(
      "SELECT " + columns + " FROM posts p WHERE p.id=? AND deleted_at IS NULL",
    )
    .get(z.uuid().parse(id)) as Item | undefined;
  if (!row) throw missing();
  return row;
}
export function lookup(raw: unknown) {
  const { q, type, page, collection } = z
    .object({
      q: z.string().trim().max(100).default(""),
      type: z.enum(["", "post", "page", "note"]).default(""),
      page: z.coerce.number().int().min(1).max(100000).default(1),
      collection: z.union([z.literal(""), z.uuid()]).default(""),
    })
    .parse(raw);
  publishDue();
  const params: Record<string, string | number> = {};
  let from = " FROM posts p ";
  let where = " WHERE p.deleted_at IS NULL ";
  if (collection) {
    from += " JOIN collection_posts c ON c.post_id=p.id ";
    where += " AND c.collection_id=@collection";
    params.collection = collection;
  }
  if (type) {
    where += " AND p.type=@type";
    params.type = type;
  }
  if (q) {
    const filter = adminFilter(q);
    from += " JOIN knowledge_fts f ON f.rowid=p.public_id ";
    where += " AND " + filter.where;
    params.query = filter.value;
  }
  const total = db()
    .prepare("SELECT count(*)" + from + where)
    .pluck()
    .get(params) as number;
  const order = collection
    ? "c.sort_order"
    : q && Array.from(q).length >= 3
      ? "f.rank"
      : "p.updated_at DESC";
  const rows = db()
    .prepare(
      "SELECT " +
        columns +
        from +
        where +
        " ORDER BY " +
        order +
        ",p.public_id DESC LIMIT 20 OFFSET @offset",
    )
    .all({ ...params, offset: (page - 1) * 20 }) as Item[];
  return { rows, page, total };
}
export type Outgoing = {
  label: string;
  id: string | null;
  title: string | null;
  publicId: number | null;
  ambiguous: number;
};
function outgoing(id: string) {
  return db()
    .prepare(
      `SELECT l.label,p.id,p.title,p.public_id AS publicId,
 (SELECT count(*)>1 FROM knowledge_names n WHERE n.name=l.target_key) AS ambiguous
 FROM resolved_links l LEFT JOIN posts p ON p.id=l.target_id WHERE source_id=? ORDER BY l.label`,
    )
    .all(id) as Outgoing[];
}
function incoming(id: string) {
  return db()
    .prepare(
      "SELECT DISTINCT " +
        columns +
        ` FROM posts p JOIN resolved_links l ON p.id=l.source_id
 JOIN knowledge_names n ON n.name=l.target_key WHERE n.post_id=? AND l.target_id=? ORDER BY p.updated_at DESC`,
    )
    .all(id, id) as Item[];
}
export function connections(id: string) {
  const post = item(id);
  return { post, links: outgoing(id), backlinks: incoming(id) };
}
export function unresolved(notesOnly = false) {
  return db()
    .prepare(
      `SELECT l.label,p.title,p.id,p.public_id AS publicId,
 (SELECT count(*)>1 FROM knowledge_names n WHERE n.name=l.target_key) AS ambiguous
 FROM resolved_links l JOIN posts p ON p.id=l.source_id WHERE l.target_id IS NULL ${notesOnly ? "AND p.type='note'" : ""} ORDER BY p.updated_at DESC,l.label ${notesOnly ? "" : "LIMIT 100"}`,
    )
    .all() as {
    id: string;
    publicId: number;
    title: string;
    label: string;
    ambiguous: number;
  }[];
}
export function graph(rootId: string, depth: unknown) {
  const limit = z.coerce.number().int().min(1).max(3).default(1).parse(depth);
  const root = item(rootId);
  const nodes = [{ ...root, distance: 0 }],
    ids = new Set([root.id]);
  const edges = new Map<string, { source: string; target: string }>();
  let truncated = false;
  for (const node of nodes) {
    if (node.distance >= limit) continue;
    const neighbors = db()
      .prepare(
        "SELECT " +
          columns +
          `,l.source_id AS source,l.target_id AS target FROM resolved_links l
 JOIN posts p ON p.id=CASE WHEN l.source_id=@id THEN l.target_id ELSE l.source_id END
 WHERE (l.source_id=@id OR l.target_id=@id) AND l.target_id IS NOT NULL
 AND l.source_id<>l.target_id ORDER BY p.public_id LIMIT 101`,
      )
      .all({ id: node.id }) as (Item & { source: string; target: string })[];
    if (neighbors.length > 100) truncated = true;
    for (const { source, target, ...other } of neighbors.slice(0, 100)) {
      if (edges.size >= 80) {
        truncated = true;
        break;
      }
      if (!ids.has(other.id)) {
        if (nodes.length >= 32) {
          truncated = true;
          continue;
        }
        ids.add(other.id);
        nodes.push({ ...other, distance: node.distance + 1 });
      }
      edges.set(source + target, { source, target });
    }
  }
  return { nodes, edges: [...edges.values()], truncated };
}
export function reindex() {
  const sqlite = db();
  return sqlite
    .transaction(() => {
      sqlite.exec(
        "DELETE FROM knowledge_links; DELETE FROM knowledge_names; DELETE FROM knowledge_fts; DELETE FROM public_fts; INSERT INTO knowledge_input SELECT * FROM knowledge_input;",
      );
      return {
        indexed: sqlite
          .prepare("SELECT count(*) FROM knowledge_fts")
          .pluck()
          .get(),
      };
    })
    .immediate();
}
export function wikiTargets(id: string, preview: boolean) {
  const sql = preview
    ? "SELECT target_key AS name,target_id AS id FROM resolved_links WHERE source_id=? AND target_id IS NOT NULL"
    : `SELECT l.target_key AS name,min(p.public_id) AS id FROM knowledge_links l
 JOIN knowledge_names n ON n.name=l.target_key
 JOIN posts p ON p.id=n.post_id
 WHERE l.source_id=? AND p.visibility='public' AND p.status='published' AND p.type IN ('post','page')
 AND p.published_at<=? AND p.deleted_at IS NULL GROUP BY l.target_key HAVING count(*)=1`;
  const rows = db()
    .prepare(sql)
    .all(...(preview ? [id] : [id, Date.now()])) as {
    name: string;
    id: string | number;
  }[];
  return new Map(
    rows.map((r) => [
      r.name,
      preview ? "/admin/posts/" + r.id : "/archives/" + r.id + "/",
    ]),
  );
}
export function globalGraph() {
  const nodes = db()
    .prepare(
      "SELECT id,title,public_id as publicId FROM posts WHERE type='note' AND deleted_at IS NULL ORDER BY public_id",
    )
    .all() as Pick<Item, "id" | "title" | "publicId">[];
  const edges = db()
    .prepare(
      `SELECT DISTINCT source_id AS source,target_id AS target FROM resolved_links l JOIN posts a ON a.id=l.source_id JOIN posts b ON b.id=l.target_id WHERE a.type='note' AND b.type='note' AND a.id<>b.id`,
    )
    .all() as { source: string; target: string }[];
  return { nodes, edges };
}
export function auditNotes() {
  const { nodes, edges } = globalGraph();
  const linked = new Set(edges.flatMap((e) => [e.source, e.target]));
  return {
    isolated: nodes.filter((n) => !linked.has(n.id)),
    broken: unresolved(true),
  };
}
