import "server-only";
import { database } from "@/core/database";

// Quote the whole input as a literal phrase. Trigram MATCH cannot handle 1–2 characters.
function predicate(table: "public_fts" | "knowledge_fts", query: string) {
  if (Array.from(query).length < 3)
    return {
      where:
        "(instr(lower(f.title),lower(@query)) OR instr(lower(f.excerpt),lower(@query)) OR instr(lower(f.body),lower(@query)))",
      value: query,
    };
  return {
    where: table + " MATCH @query",
    value: '"' + query.replaceAll('"', '""') + '"',
  };
}
export function publicHits(query: string) {
  const { where, value } = predicate("public_fts", query);
  const hits = database()
    .$client.prepare("SELECT f.rowid AS id FROM public_fts f WHERE " + where)
    .all({ query: value }) as { id: number }[];
  return new Set(hits.map((h) => h.id));
}
export function adminFilter(query: string) {
  return predicate("knowledge_fts", query);
}
