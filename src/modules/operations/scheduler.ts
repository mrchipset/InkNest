import { operation, Unavailable } from "@/core/operation";
import { logEvent } from "@/core/events";
import { publishDue } from "../content/repository";

export const interval = 15000;
export async function tick() {
  try {
    return await operation("site", async () => publishDue());
  } catch (e) {
    if (!(e instanceof Unavailable))
      logEvent({ module: "scheduler", event: "failure", status: 500 });
    return 0;
  }
}
export function startScheduler() {
  const runtime = globalThis as typeof globalThis & {
    inknestTimer?: NodeJS.Timeout;
  };
  if (runtime.inknestTimer) return;
  logEvent({ module: "scheduler", event: "started", status: 200 });
  void tick();
  runtime.inknestTimer = setInterval(() => void tick(), interval);
  runtime.inknestTimer.unref();
}
