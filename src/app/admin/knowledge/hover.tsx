"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { flatten } from "@/modules/editor/blocks";
import { plain } from "@/modules/knowledge/text";
export default function Hover() {
  const [card, set] = useState<{
    x: number;
    y: number;
    title: string;
    body: string;
  }>();
  useEffect(() => {
    let timer: number,
      request: AbortController | undefined,
      active: Element | null = null;
    function hide() {
      active = null;
      clearTimeout(timer);
      request?.abort();
      set(undefined);
    }
    function show(event: Event) {
      const anchor =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href^="/admin/posts/"]')
          : null;
      if (anchor === active) return;
      hide();
      if (!anchor || !/^\/admin\/posts\/[a-f\d-]{36}$/.test(anchor.pathname))
        return;
      active = anchor;
      timer = window.setTimeout(async () => {
        const controller = (request = new AbortController());
        try {
          const res = await fetch(
            "/api/v1/posts/" + anchor.pathname.split("/").pop(),
            { signal: controller.signal },
          );
          if (!res.ok) return;
          const { data } = await res.json();
          if (controller.signal.aborted) return;
          const rect = anchor.getBoundingClientRect();
          set({
            x: Math.max(8, Math.min(rect.left, window.innerWidth - 344)),
            y:
              rect.bottom + 200 > window.innerHeight
                ? Math.max(8, rect.top - 190)
                : rect.bottom + 8,
            title: data.title,
            body: (
              data.excerpt ||
              flatten(data.contentJson).map(plain).join(" ").trim() ||
              "暂无正文"
            ).slice(0, 180),
          });
        } catch {
          /* Ignore navigation and expired sessions. */
        }
      }, 300);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") hide();
    }
    for (const event of ["mouseover", "focusin"])
      document.addEventListener(event, show);
    document.addEventListener("focusout", hide);
    document.addEventListener("mouseleave", hide);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", hide, true);
    return () => {
      hide();
      for (const event of ["mouseover", "focusin"])
        document.removeEventListener(event, show);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("mouseleave", hide);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);
  return card
    ? createPortal(
        <aside
          role="tooltip"
          style={{
            position: "fixed",
            pointerEvents: "none",
            zIndex: 9999,
            left: card.x,
            top: card.y,
            width: "min(300px, 78vw)",
            maxHeight: 145,
            overflow: "hidden",
            overflowWrap: "anywhere",
            background: "Canvas",
            color: "CanvasText",
            border: "1px solid #8aaca780",
            boxShadow: "0 8px 30px #14292328",
            borderRadius: 12,
            padding: 14,
            lineHeight: 1.55,
            fontSize: 14,
          }}
        >
          <strong>{card.title}</strong>
          <div>{card.body}</div>
        </aside>,
        document.body,
      )
    : null;
}
