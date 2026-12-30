import { NextResponse, type NextRequest } from "next/server";
import { recoveryState } from "./core/recovery";

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/\/+$/, "") || "/";
  if (!recoveryState().maintenance) return NextResponse.next();
  if (
    request.method === "GET" &&
    [
      "/admin/system",
      "/api/v1/settings",
      "/api/v1/system/diagnostics",
      "/api/v1/system/logs",
    ].includes(path)
  )
    return NextResponse.next();
  if (
    [
      "/admin",
      "/admin/maintenance",
      "/api/v1/system/health",
      "/api/v1/backup",
      "/api/v1/auth/login",
      "/api/v1/auth/logout",
      "/api/v1/auth/me",
    ].includes(path)
  )
    return NextResponse.next();
  const headers = {
    "Cache-Control": "private, no-store",
    "Retry-After": "120",
  };
  if (path.startsWith("/api/"))
    return NextResponse.json(
      { error: { code: "MAINTENANCE", message: "站点正在维护，请稍后重试" } },
      { status: 503, headers },
    );
  return new NextResponse("站点正在维护，请稍后再试。", {
    status: 503,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}
export const config = { matcher: ["/((?!_next/).*)"] };
