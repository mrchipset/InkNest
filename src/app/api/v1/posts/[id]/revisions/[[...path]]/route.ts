import { NextRequest } from "next/server";
import { body, handle, success } from "@/core/http";
import { requireSession } from "@/modules/auth/service";
import { history, restore, missing } from "@/modules/content/service";
type Ctx = { params: Promise<{ id: string; path?: string[] }> };
async function route(req: NextRequest, ctx: Ctx) {
  return handle(req, async () => {
    requireSession(req.cookies.get("cms_session")?.value);
    const { id, path = [] } = await ctx.params;
    if (req.method === "GET" && path.length <= 1)
      return success(history(id, path[0]));
    if (req.method === "POST" && path.length === 2 && path[1] === "restore")
      return success(restore(id, path[0], await body(req)));
    throw missing();
  });
}
export { route as GET, route as POST };
