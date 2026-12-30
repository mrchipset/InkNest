import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { config } from "./config";
import { operation, Unavailable } from "./operation";
import { logEvent } from "./events";
export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function success(data: unknown, meta: unknown = {}) {
  return NextResponse.json({ data, meta });
}
export async function handle(
  request: Request,
  run: () => Promise<NextResponse>,
  auth: "session" | "bearer" | "control" = "session",
) {
  const requestId = crypto.randomUUID();
  let response: NextResponse;
  try {
    if (
      auth !== "bearer" &&
      request.method !== "GET" &&
      (request.headers.get("origin") !== config().APP_URL ||
        request.headers.get("x-cms-request") !== "1")
    )
      throw new Failure(403, "FORBIDDEN", "请求来源无效");
    const path = new URL(request.url).pathname;
    const session = /^\/api\/v1\/auth\/(login|logout)\/?$/.test(path);
    response =
      auth === "control" || (request.method === "GET" && auth !== "bearer")
        ? await run()
        : await operation(session ? "session" : "site", run);
  } catch (e) {
    const err =
      e instanceof Unavailable
        ? new Failure(503, "MAINTENANCE", e.message)
        : e instanceof Failure
          ? e
          : e instanceof ZodError
            ? new Failure(422, "VALIDATION_ERROR", "输入格式有误")
            : new Failure(500, "INTERNAL_ERROR", "服务异常");
    response = NextResponse.json(
      {
        error: { code: err.code, message: err.message, details: [], requestId },
      },
      { status: err.status },
    );
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Request-Id", requestId);
  const moduleName = new URL(request.url).pathname.split("/")[3];
  logEvent({
    event: "request",
    requestId,
    method: request.method,
    status: response.status,
    module:
      moduleName === "auth" ||
      moduleName === "agent" ||
      moduleName === "backup" ||
      moduleName === "analytics" ||
      moduleName === "settings"
        ? moduleName
        : ["posts", "public", "tags", "categories", "media"].includes(
              moduleName,
            )
          ? "content"
          : "system",
  });
  return response;
}
export async function body(request: Request, limit = 4096) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/json"
  )
    throw new Failure(415, "INVALID_TYPE", "需要 JSON 请求");
  const reader = request.body?.getReader();
  let raw = "";
  const decoder = new TextDecoder();
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Failure(413, "TOO_LARGE", "请求过大");
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(raw + decoder.decode()) as unknown;
  } catch {
    throw new Failure(422, "VALIDATION_ERROR", "JSON 格式有误");
  }
}
