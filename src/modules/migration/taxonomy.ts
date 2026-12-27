import { randomUUID } from "node:crypto";
import { categories, tags } from "@/core/database/schema";
import type { Plan } from "./plan";

export function taxonomy(plan: Plan) {
  const terms = new Map(plan.source.terms.map((t) => [t.mid, t]));
  const assigned = new Map<number, { id: string; kind: "category" | "tag" }>();
  const existing = {
    category: plan.db.select().from(categories).all(),
    tag: plan.db.select().from(tags).all(),
  };
  const taken = new Set<string>();
  for (const kind of ["category", "tag"] as const)
    for (const t of existing[kind]) taken.add(kind + ":" + t.slug);
  const visiting = new Set<number>();
  function visit(mid: number): string {
    const done = assigned.get(mid);
    if (done) return done.id;
    const term = terms.get(mid);
    if (!term || visiting.has(mid))
      throw Error("Invalid taxonomy tree at mid " + mid);
    visiting.add(mid);
    const { kind, name } = term;
    if (!name.trim() || name.length > 60)
      throw Error("Invalid term name at mid " + mid);
    const parentId =
      kind === "category" && term.parent ? visit(term.parent) : null;
    if (parentId && terms.get(term.parent)?.kind !== "category")
      throw Error("Invalid parent " + mid);
    const base =
      term.slug
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .slice(0, 100) || kind + "-" + mid;
    const same = existing[kind].find(
      (t) =>
        t.slug === base &&
        t.name === name &&
        (!("parentId" in t) || t.parentId === parentId),
    );
    const id = plan.previous(kind, mid)?.targetId ?? same?.id ?? randomUUID();
    let slug = base;
    if (!same && !plan.previous(kind, mid)) {
      let suffix = 0;
      while (taken.has(kind + ":" + slug))
        slug = base + "-" + mid + "-" + ++suffix;
      if (slug !== base)
        plan.warnings.push("Renamed conflicting " + kind + " slug at " + mid);
    }
    taken.add(kind + ":" + slug);
    plan.add(
      kind,
      mid,
      id,
      { term, parentId },
      (db) => {
        if (same) return;
        if (kind === "category")
          db.insert(categories).values({ id, name, slug, parentId }).run();
        else db.insert(tags).values({ id, name, slug }).run();
      },
      !same,
    );
    visiting.delete(mid);
    assigned.set(mid, { kind, id });
    return id;
  }
  for (const mid of terms.keys()) visit(mid);
  return assigned;
}
