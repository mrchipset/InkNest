import type { NextRequest } from "next/server";
import { body, handle, success } from "@/core/http";
import { requireSession } from "@/modules/auth/service";
import { overview, manageBackup } from "@/modules/backup/control";
async function route(request: NextRequest) {
  return handle(
    request,
    async () => {
      const token = request.cookies.get("cms_session")?.value;
      requireSession(token);
      if (request.method === "GET") return success(await overview());
      return success(await manageBackup(token, await body(request)));
    },
    "control",
  );
}
export { route as GET, route as POST };
