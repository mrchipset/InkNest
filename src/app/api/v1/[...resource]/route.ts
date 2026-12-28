import { claim } from "@/modules/agent/review";
import { dashboard, manage } from "@/modules/agent/identity";
import { reorderPages } from "@/modules/content/pages";
import { changeSeries } from "@/modules/content/series";
import { tree, organize, importNote } from "@/modules/knowledge/folders";
import * as knowledge from "@/modules/knowledge/service";
import { changeCollection } from "@/modules/knowledge/collections";
import { saveSite } from "@/modules/themes/site";
import { NextRequest } from "next/server";
import { z } from "zod";
import { body, handle, success } from "@/core/http";
import { requireSession } from "@/modules/auth/service";
import * as content from "@/modules/content/service";

async function route(
  req: NextRequest,
  ctx: { params: Promise<{ resource: string[] }> },
) {
  return handle(req, async () => {
    const { resource } = await ctx.params;
    const [area, key, sub] = z
      .array(z.string().min(1).max(80))
      .max(3)
      .parse(resource);
    const query = Object.fromEntries(req.nextUrl.searchParams);
    const { method } = req;
    if (area === "public" && method === "GET") {
      if (key === "posts") {
        if (!sub) {
          const result = content.browse(query, "public");
          return success(result.data, result.meta);
        }
        const row = content.readPublic(sub);
        if (row) return success(row);
      }
      if (!sub && (key === "tags" || key === "categories"))
        return success(content.terms(key, true));
      throw content.missing();
    }
    const session = requireSession(req.cookies.get("cms_session")?.value);
    if (area === "series" && !key && method === "POST")
      return success(changeSeries(await body(req, 65536)));
    if (area === "agents" && key === "claim" && sub && method === "POST")
      return success(claim(session.userId, sub, await body(req)));
    if (area === "agents" && !key) {
      if (method === "GET") return success(dashboard(session.userId));
      if (method === "POST")
        return success(manage(session.userId, await body(req)));
    }
    if (area === "pages" && key === "order" && !sub && method === "PUT")
      return success(reorderPages(await body(req, 1024 * 1024)));
    if (area === "collections") {
      return success(
        changeCollection(
          method,
          key,
          sub,
          ["POST", "PUT", "PATCH"].includes(method)
            ? await body(req, 32768)
            : undefined,
        ),
      );
    }
    if (area === "knowledge") {
      if (key === "import" && !sub && method === "POST")
        return success(
          importNote(session.userId, await body(req, 1024 * 1024)),
        );
      if (key === "tree" && !sub) {
        if (method === "GET") return success(tree());
        if (method === "POST") return success(organize(await body(req)));
      }
      if (method === "GET") {
        if (key === "search" && !sub) return success(knowledge.lookup(query));
        if (key === "unresolved" && !sub)
          return success(knowledge.unresolved());
        if (key === "graph" && !sub)
          return success(knowledge.graph(query.rootId, query.depth));
        if (
          sub &&
          (key === "links" || key === "backlinks" || key === "connections")
        ) {
          const data = knowledge.connections(sub);
          return success(key === "connections" ? data : data[key]);
        }
      }
      if (method === "POST" && key === "reindex" && !sub)
        return success(knowledge.reindex());
      throw content.missing();
    }
    if (area === "appearance" && !key && method === "PATCH")
      return success(await saveSite(await body(req, 16384)));
    if ((area === "categories" || area === "tags") && !sub)
      return success(
        content.taxonomy(
          area,
          method,
          key,
          method === "POST" || method === "PATCH" ? await body(req) : undefined,
        ),
      );
    if (area !== "posts") throw content.missing();
    if (method === "GET") {
      if (!key) {
        const scope = z
          .enum(["admin", "trash"])
          .default("admin")
          .parse(query.scope);
        const result = content.browse(query, scope);
        return success(result.data, result.meta);
      }
      if (!sub || sub === "preview") return success(content.adminPost(key));
    }
    if (method === "POST" && !key)
      return success(
        content.create(session.userId, await body(req, 1024 * 1024)),
      );
    if (key) {
      if (method === "PATCH" && !sub)
        return success(
          content.modify(key, "edit", await body(req, 1024 * 1024)),
        );
      if (method === "DELETE" && !sub)
        return success(content.modify(key, "delete", await body(req)));
      if (
        method === "POST" &&
        sub &&
        ["publish", "unpublish", "restore", "schedule"].includes(sub)
      )
        return success(content.modify(key, sub, await body(req)));
    }
    throw content.missing();
  });
}
export {
  route as GET,
  route as POST,
  route as PATCH,
  route as PUT,
  route as DELETE,
};
