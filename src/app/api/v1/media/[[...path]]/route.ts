import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { body, handle, success } from "@/core/http";
import { current, requireSession } from "@/modules/auth/service";
import * as service from "@/modules/media/service";
import { Failure } from "@/core/http";
async function route(
  req: NextRequest,
  ctx: { params: Promise<{ path?: string[] }> },
) {
  return handle(req, async () => {
    const [id, action] = z
      .array(z.string().max(64))
      .max(2)
      .parse((await ctx.params).path ?? []);
    const token = req.cookies.get("cms_session")?.value;
    const params = Object.fromEntries(req.nextUrl.searchParams);
    if (action === "file" && req.method === "GET") {
      const { data, mime } = await service.file(
        id,
        params.variant,
        !!current(token),
      );
      return new NextResponse(new Uint8Array(data), {
        headers: {
          "Content-Type": mime,
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'",
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      });
    }
    requireSession(token);
    if (req.method === "GET") {
      if (!id) {
        const result = service.list(params);
        return success(result.data, result.meta);
      }
      if (action === "references") return success(service.references(id));
      if (!action) return success(service.details(id));
    }
    if (!action && id) {
      if (req.method === "POST" && id === "upload")
        return success(await service.upload(await service.parseUpload(req)));
      if (req.method === "DELETE") return success(await service.remove(id));
      if (req.method === "PATCH")
        return success(service.describe(id, await body(req)));
    }
    throw new Failure(404, "NOT_FOUND", "接口不存在");
  });
}
export { route as GET, route as POST, route as PATCH, route as DELETE };
