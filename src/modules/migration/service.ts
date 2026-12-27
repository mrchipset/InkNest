import type { Options, Report } from "./model";
import { readTypecho } from "./typecho";
export async function run(options: Options): Promise<Report> {
  if (options.action === "inspect") {
    const s = readTypecho(options.source!);
    return {
      sourceId: s.id,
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
  throw Error("Unsupported migration action: " + options.action);
}
