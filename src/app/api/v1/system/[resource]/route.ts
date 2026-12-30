import type { NextRequest } from "next/server";
import { Failure, handle, success } from "@/core/http";
import { recentEvents } from "@/core/events";
import { requireSession } from "@/modules/auth/service";
import { diagnostics } from "@/modules/operations/diagnostics";
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ resource: string }> },
) {
  return handle(request, async () => {
    requireSession(request.cookies.get("cms_session")?.value);
    const { resource } = await params;
    if (resource === "diagnostics") return success(await diagnostics());
    if (resource === "logs") return success(recentEvents());
    throw new Failure(404, "NOT_FOUND", "接口不存在");
  });
}
