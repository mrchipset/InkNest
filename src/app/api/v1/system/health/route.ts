import { handle, success, Failure } from "@/core/http";
import { needsSetup } from "@/modules/auth/service";
export function GET(req: Request) {
  return handle(req, async () => {
    try {
      needsSetup();
    } catch {
      throw new Failure(503, "UNAVAILABLE", "数据库未就绪");
    }
    return success({ status: "ok" });
  });
}
