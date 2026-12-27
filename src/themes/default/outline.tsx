"use client";
import { useEffect, useRef, useState } from "react";
export function Outline({
  items,
}: {
  items: { id: string; label: string; level: number }[];
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("");
  useEffect(() => {
    const desktop = window.matchMedia("(min-width:901px)");
    function resizePanel() {
      if (panel.current) panel.current.open = desktop.matches;
    }
    resizePanel();
    const headings = items.map((i) => document.getElementById(i.id));
    const article = document.querySelector(".ink .reading");
    if (!article) return;
    function update() {
      const rect = article!.getBoundingClientRect();
      const end =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1;
      const fraction = end
        ? 1
        : Math.min(
            1,
            Math.max(
              0,
              -rect.top / Math.max(1, rect.height - window.innerHeight),
            ),
          );
      if (bar.current) bar.current.style.transform = "scaleX(" + fraction + ")";
      let current = "";
      for (const h of headings) {
        if (h && !end && h.getBoundingClientRect().top > 100) break;
        if (h) current = h.id;
      }
      setActive(current);
    }
    update();
    desktop.addEventListener("change", resizePanel);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(article);
    return () => {
      observer.disconnect();
      desktop.removeEventListener("change", resizePanel);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items]);
  const min = Math.min(...items.map((i) => i.level));
  return (
    <>
      <div ref={bar} className="ink-progress" />
      {items.length > 0 && (
        <aside className="ink-outline">
          <details ref={panel} open>
            <summary>文章目录</summary>
            <nav aria-label="文章目录">
              {items.map((i) => (
                <a
                  key={i.id}
                  onClick={() => {
                    if (
                      panel.current &&
                      window.matchMedia("(max-width:900px)").matches
                    )
                      panel.current.open = false;
                  }}
                  style={{ paddingLeft: 12 + 12 * (i.level - min) }}
                  aria-current={i.id === active ? "location" : undefined}
                  href={"#" + i.id}
                >
                  {i.label}
                </a>
              ))}
            </nav>
          </details>
        </aside>
      )}
    </>
  );
}
