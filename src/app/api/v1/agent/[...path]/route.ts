import { NextRequest } from "next/server";
import { z } from "zod";
import { config } from "@/core/config";
import { body, handle, success, Failure } from "@/core/http";
import { uploadImage } from "@/modules/agent/images";
import { parseUpload } from "@/modules/media/service";
import {
  audit,
  identify,
  requireUpload,
  type Agent,
} from "@/modules/agent/identity";
import { get, list, writeDraft } from "@/modules/agent/drafts";
import { catalog, search } from "@/modules/content/catalog";
import { terms, missing } from "@/modules/content/service";
import { pathFor } from "@/modules/content/model";

async function route(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  let agent: Agent | undefined,
    action = "denied",
    resource: string | undefined;
  const response = await handle(
    req,
    async () => {
      const url = new URL(config().APP_URL);
      if (
        url.protocol === "https:" &&
        (req.headers.get("x-forwarded-proto") ??
          req.nextUrl.protocol.slice(0, -1)) !== "https"
      )
        throw new Failure(403, "HTTPS_REQUIRED", "需要 HTTPS");
      if (req.headers.has("origin") && req.headers.get("origin") !== url.origin)
        throw new Failure(403, "FORBIDDEN", "请求来源无效");
      agent = identify(req.headers.get("authorization"));
      const { path } = await ctx.params;
      if (path.length > 2) throw missing();
      const [area, id] = path;
      const query = req.nextUrl.searchParams;
      const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .parse(query.get("page") ?? 1);
      if (area === "images" && !id && req.method === "POST") {
        action = "image.upload";
        requireUpload(agent);
        const image = await uploadImage(agent, await parseUpload(req));
        resource = image.id;
        return success({
          id: image.id,
          url: image.url,
          width: image.width,
          height: image.height,
        });
      }
      if (area === "drafts") {
        if (id) resource = z.uuid().parse(id);
        if (req.method === "GET") {
          action = id ? "draft.get" : "draft.list";
          return success(id ? get(agent, id) : list(agent, page));
        }
        if ((!id && req.method === "POST") || (id && req.method === "PATCH")) {
          action = id ? "draft.update" : "draft.create";
          const result = writeDraft(agent, await body(req, 1024 * 1024), id);
          resource = result.id;
          return success(result);
        }
      }
      if (!id && req.method === "GET") {
        if (area === "tags" || area === "categories") {
          action = area + ".list";
          return success(terms(area, true));
        }
        if (area === "posts") {
          action = "posts.search";
          const q = z
            .string()
            .trim()
            .max(100)
            .parse(query.get("q") ?? "");
          const rows = catalog().rows;
          return success(
            (q ? search(rows, q) : rows)
              .slice((page - 1) * 20, page * 20)
              .map(({ title, publicId, date }) => ({
                title,
                date,
                publicId,
                url: url.origin + pathFor(publicId),
              })),
          );
        }
      }
      throw missing();
    },
    "bearer",
  );
  if (agent) audit(agent.id, action, response.status, resource);
  if (response.status === 401)
    response.headers.set("WWW-Authenticate", "Bearer");
  return response;
}
export { route as GET, route as POST, route as PATCH };
