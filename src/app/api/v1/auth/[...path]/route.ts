import { NextRequest } from "next/server";
import { z } from "zod";
import { config } from "@/core/config";
import { body, Failure, handle, success } from "@/core/http";
import * as auth from "@/modules/auth/service";

function respond(token: string) {
  const result = success({ ok: true });
  result.cookies.set("cms_session", token, {
    httpOnly: true,
    secure: config().APP_URL.startsWith("https:"),
    path: "/",
    sameSite: "strict",
    maxAge: token ? auth.lifetime : 0,
  });
  return result;
}
async function route(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
) {
  return handle(req, async () => {
    const { path } = await ctx.params;
    const [action, id] = z.array(z.string().max(64)).min(1).max(2).parse(path);
    const key = req.method + " " + action;
    if (path.length === 1) {
      if (key === "POST setup") {
        await auth.setup(await body(req));
        return success({ ok: true });
      }
      if (key === "POST login")
        return respond(await auth.login(await body(req)));
    }
    const session = auth.requireSession(req.cookies.get("cms_session")?.value);
    if (path.length === 2 && key === "DELETE sessions") {
      auth.revoke(session, id);
      return id === session.id ? respond("") : success({ ok: true });
    }
    if (path.length === 1)
      switch (key) {
        case "GET me":
          return success({ id: session.userId, username: session.username });
        case "GET sessions":
          return success(auth.list(session));
        case "POST logout":
          auth.revoke(session, session.id);
          return respond("");
        case "POST password":
          await auth.changePassword(await body(req));
          return respond("");
      }
    throw new Failure(404, "NOT_FOUND", "接口不存在");
  });
}
export { route as GET, route as POST, route as DELETE };
