import "server-only";
import { after } from "next/server";
import { record, excluded } from "./events";

// Route handlers only schedule work for successful, non-prefetched GETs.
export function track(request: Request, post?: number) {
  if (request.method !== "GET" || excluded(request.headers)) return;
  const ua = request.headers.get("user-agent") ?? "";
  try {
    after(() => {
      try {
        record({
          kind: post ? "markdown" : "index",
          target: post ?? "/",
          headers: new Headers({ "user-agent": ua }),
        });
      } catch {
        /* A failed write must never interrupt public reading. */
      }
    });
  } catch {
    /* No request lifecycle in standalone route tests. */
  }
}
