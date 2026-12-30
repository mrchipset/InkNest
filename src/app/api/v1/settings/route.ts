import type { NextRequest } from "next/server";
import { body, handle, success } from "@/core/http";
import { config } from "@/core/config";
import { requireSession } from "@/modules/auth/service";
import { saveSettings } from "@/core/settings";
import { logEvent } from "@/core/events";
async function route(request: NextRequest) {
  return handle(request, async () => {
    requireSession(request.cookies.get("cms_session")?.value);
    const { options, base, defaultTimezone, maxBytes } = config();
    if (request.method === "GET")
      return success({ options, defaultTimezone, maxBytes });
    const saved = saveSettings(base, await body(request), maxBytes);
    logEvent({ module: "settings", event: "settings_saved", status: 200 });
    return success(saved);
  });
}
export { route as GET, route as PATCH };
