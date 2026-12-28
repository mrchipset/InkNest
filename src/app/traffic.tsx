import { headers } from "next/headers";
import { after } from "next/server";
import {
  classify,
  excluded,
  record,
  dayOf,
  preferences,
  target,
} from "@/modules/analytics/events";
import View from "./view";

export async function Traffic({ page }: { page: number | string }) {
  let day: string;
  try {
    const h = await headers();
    if (excluded(h)) return null;
    const key = target.parse(page);
    const ua = h.get("user-agent") ?? "";
    if (classify(ua).audience !== "unknown") {
      if (!h.has("rsc"))
        after(() => {
          try {
            record({
              kind: "html",
              target: key,
              headers: new Headers({ "user-agent": ua }),
            });
          } catch {
            /* Best effort. */
          }
        });
      return null;
    }
    if (!preferences().enabled) return null;
    day = dayOf();
  } catch {
    return null;
  }
  return <View page={page} day={day} />;
}
