import { it, expect, vi } from "vitest";
import { Traffic } from "@/app/traffic";
import { track } from "@/modules/analytics/track";
import { preferences, record } from "@/modules/analytics/events";
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "user-agent": "Mozilla/5.0" }),
}));
vi.mock("next/server", () => ({ after: (fn: () => void) => fn() }));
vi.mock("@/modules/analytics/events", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/modules/analytics/events")>();
  const unavailable = () => {
    throw Error("Analytics storage unavailable");
  };
  return {
    ...original,
    preferences: vi.fn(unavailable),
    record: vi.fn(unavailable),
  };
});
it("fails open for rendering and for deferred document analytics", async () => {
  await expect(Traffic({ page: "/" })).resolves.toBeNull();
  expect(preferences).toHaveBeenCalledOnce();
  track(new Request("https://example.org/llms.txt", { method: "HEAD" }));
  expect(record).not.toHaveBeenCalled();
  track(new Request("https://example.org/llms.txt"));
  expect(record).toHaveBeenCalledOnce();
});
