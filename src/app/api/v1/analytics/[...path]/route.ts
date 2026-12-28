import { type NextRequest } from "next/server";
import { body, handle, success, Failure } from "@/core/http";
import { requireSession } from "@/modules/auth/service";
import { beacon, cleanup, configure, record } from "@/modules/analytics/events";
import { report } from "@/modules/analytics/report";

async function route(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return handle(req, async () => {
    const path = (await context.params).path.join("/");
    if (req.method === "POST" && path === "collect") {
      const input = beacon.parse(await body(req, 1024));
      try {
        record({ ...input, headers: req.headers, kind: "html" });
      } catch {
        /* No information about storage or private targets in response. */
      }
      return success(null);
    }
    requireSession(req.cookies.get("cms_session")?.value);
    if (req.method === "PATCH" && path === "settings")
      return success(configure(await body(req)));
    if (req.method === "POST" && path === "retention/run")
      return success({ removed: cleanup() });
    const keys = {
      overview: "overview",
      trends: "trends",
      "top-posts": "topPosts",
      sources: "sources",
      agents: "agentPosts",
      devices: "devices",
      clients: "clients",
    } as const;
    if (req.method === "GET" && Object.hasOwn(keys, path)) {
      const data = report(req.nextUrl.searchParams.get("days") ?? undefined);
      return success(data[keys[path as keyof typeof keys]]);
    }
    throw new Failure(404, "NOT_FOUND", "接口不存在");
  });
}
export { route as GET, route as POST, route as PATCH };
