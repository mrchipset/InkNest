import type { Options, Report } from "./model";
import { readTypecho } from "./typecho";
import { config } from "@/core/config";
import { registerKnowledge } from "../knowledge/text";
import Database from "better-sqlite3";
import { Plan } from "./plan";
import { taxonomy } from "./taxonomy";
import { attachments } from "./attachments";
import { content } from "./content";
import { commit } from "./commit";
import { rollback } from "./rollback";
import { check } from "@/core/database";
export async function run(options: Options): Promise<Report> {
  if (options.action === "rollback")
    return rollback(options.run!, options["dry-run"]);
  if (options.action === "inspect") {
    const s = readTypecho(options.source!);
    return {
      sourceId: s.id,
      tablePrefix: s.tablePrefix,
      categories: s.terms.filter((t) => t.kind === "category").length,
      tags: s.terms.filter((t) => t.kind === "tag").length,
      site: s.site,
      postPattern: s.postPattern,
      pagePattern: s.pagePattern,
      posts: s.entries.filter((e) => e.type === "post").length,
      pages: s.entries.filter((e) => e.type === "page").length,
      restricted: s.entries.filter((e) => e.protected || e.status !== "publish")
        .length,
      terms: s.terms.length,
      relations: s.entries.reduce((n, e) => n + e.terms.length, 0),
      attachments: s.attachments.length,
      errors: [],
      warnings: s.warnings,
    };
  }
  if (options.source) {
    const readOnly = options["dry-run"] || options.action === "verify";
    const db = new Database(config().file, {
      readonly: readOnly,
      fileMustExist: true,
    });
    try {
      registerKnowledge(db);
      db.pragma("foreign_keys=ON");
      if (
        !db
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='migration_runs'",
          )
          .get()
      )
        throw Error("Run pnpm db:migrate first");
      if (options.action === "verify") check(db);
      const version = db.pragma("data_version", { simple: true });
      const plan = new Plan(db, readTypecho(options.source), options);
      const terms = taxonomy(plan);
      const files = await attachments(plan);
      content(plan, terms, files);
      for (const key of plan.mappings.keys())
        if (!plan.seen.has(key))
          plan.warnings.push("No longer in source; retained: " + key);
      if (!readOnly && !plan.errors.length && plan.changes.length)
        return await commit(plan, version);
      return { ...plan.report(), dryRun: options["dry-run"] };
    } finally {
      db.close();
    }
  }
  throw Error("Unsupported migration action: " + options.action);
}
