"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

export default function View({
  day,
  page,
}: {
  day: string;
  page: number | string;
}) {
  const params = useSearchParams();
  useEffect(() => {
    let sent = false;
    function visible() {
      if (
        sent ||
        document.visibilityState !== "visible" ||
        navigator.doNotTrack === "1" ||
        ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
      )
        return;
      sent = true;
      try {
        const key = "inknest-visitor";
        let visitor = crypto.randomUUID() as string;
        try {
          const saved = localStorage.getItem(key);
          if (saved?.startsWith(day + ":"))
            visitor = saved.slice(day.length + 1);
          else localStorage.setItem(key, day + ":" + visitor);
        } catch {
          /* Storage blocked: use a per-view random value. */
        }
        // Client-side navigations keep the original document.referrer.
        const first = performance.getEntriesByType("navigation")[0];
        const entry =
          !first || new URL(first.name).pathname === location.pathname;
        const referrer =
          entry && document.referrer
            ? new URL(document.referrer).origin
            : undefined;
        void fetch("/api/v1/analytics/collect", {
          method: "POST",
          credentials: "same-origin",
          referrerPolicy: "no-referrer",
          keepalive: true,
          headers: { "Content-Type": "application/json", "X-CMS-Request": "1" },
          body: JSON.stringify({ target: page, visitor, referrer }),
        }).catch(() => {});
      } catch {
        /* Reading works even with restricted browser APIs. */
      }
    }
    visible();
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [day, page, params]);
  return null;
}
