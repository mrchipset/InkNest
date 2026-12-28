"use client";
import { useEffect, useRef, useState } from "react";
import {
  bookmark,
  progress,
  type Section,
  type Bookmark,
} from "@/modules/reading/anchors";
export function Outline({ items, post }: { items: Section[]; post?: number }) {
  const bar = useRef<HTMLDivElement>(null),
    sheet = useRef<HTMLDialogElement>(null),
    panel = useRef<HTMLElement>(null);
  const [active, mark] = useState(""),
    [saved, offer] = useState<Bookmark | null>(null),
    [folded, fold] = useState<string[]>([]);
  const key = post ? "inknest:position:" + post : "";
  useEffect(() => {
    const article = document.querySelector<HTMLElement>(".ink .reading");
    if (!article) return;
    const nodes = items.map((i) => document.getElementById(i.id));
    let frame = 0,
      timeout = 0,
      dirty = false;
    if (key && !location.hash && window.scrollY < 80)
      try {
        const previous = bookmark(localStorage.getItem(key));
        if (previous) queueMicrotask(() => offer(previous));
      } catch {}
    function update() {
      const rect = article!.getBoundingClientRect(),
        fraction = progress(rect.top, rect.height, innerHeight);
      if (bar.current) bar.current.style.transform = "scaleX(" + fraction + ")";
      let current = "";
      for (const h of nodes) {
        if (!h) continue;
        if (h.getBoundingClientRect().top > 100 && fraction < 1) break;
        current = h.id;
      }
      mark(current);
      return {
        anchor: current,
        fraction,
        offset: current
          ? document.getElementById(current)!.getBoundingClientRect().top
          : 0,
      };
    }
    function save() {
      if (!key || !dirty || !article?.isConnected) return;
      const entry = update();
      try {
        if (entry.fraction >= 0.98) localStorage.removeItem(key);
        else if (entry.fraction >= 0.05)
          localStorage.setItem(key, JSON.stringify(entry));
      } catch {}
    }
    function scroll() {
      dirty = true;
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          update();
        });
      clearTimeout(timeout);
      timeout = window.setTimeout(save, 240);
    }
    function reset() {
      dirty = false;
      offer(null);
    }
    const observer = new ResizeObserver(update);
    observer.observe(article);
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("pagehide", save);
    window.addEventListener("inknest-clear", reset);
    update();
    return () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", update);
      window.removeEventListener("pagehide", save);
      window.removeEventListener("inknest-clear", reset);
    };
  }, [items, key]);
  useEffect(() => {
    const box = panel.current,
      link = box?.querySelector<HTMLAnchorElement>("[aria-current]");
    if (box && link) {
      const y =
        link.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (y < 0 || y > box.clientHeight - 42)
        box.scrollTop += y - box.clientHeight / 2;
    }
  }, [active, folded]);
  function resume() {
    if (!saved) return;
    const article = document.querySelector(".reading")!.getBoundingClientRect();
    const node = document.getElementById(saved.anchor);
    const delta = node
      ? node.getBoundingClientRect().top - saved.offset
      : article.top + saved.fraction * (article.height - innerHeight);
    offer(null);
    window.scrollBy(0, delta);
  }
  function navigation() {
    const min = Math.min(...items.map((i) => i.level));
    let hidden = Infinity;
    return (
      <nav aria-label="文章目录">
        {items.map((item, i) => {
          if (item.level > hidden) return null;
          hidden = Infinity;
          const collapsed = folded.includes(item.id);
          if (collapsed) hidden = item.level;
          return (
            <div
              className="toc-row"
              key={item.id}
              style={{ paddingLeft: 10 * (item.level - min) }}
            >
              <a
                aria-current={item.id === active ? "location" : undefined}
                href={"#" + item.id}
                onClick={() => sheet.current?.close()}
              >
                {item.label}
              </a>
              {items[i + 1]?.level > item.level && (
                <button
                  aria-label={(collapsed ? "展开" : "折叠") + item.label}
                  aria-expanded={!collapsed}
                  onClick={() =>
                    fold(
                      collapsed
                        ? folded.filter((id) => id !== item.id)
                        : [...folded, item.id],
                    )
                  }
                >
                  {collapsed ? "+" : "−"}
                </button>
              )}
            </div>
          );
        })}
      </nav>
    );
  }
  return (
    <>
      <div ref={bar} className="ink-progress" />
      {items.length > 0 && (
        <aside ref={panel} className="ink-outline">
          <details open>
            <summary>文章目录</summary>
            {navigation()}
          </details>
        </aside>
      )}
      <div className="reader-dock">
        {items.length > 0 && (
          <button
            className="reader-action mobile-toc"
            onClick={() => {
              sheet.current?.showModal();
              sheet.current
                ?.querySelector("[aria-current]")
                ?.scrollIntoView({ block: "center" });
            }}
          >
            目录
          </button>
        )}
        <button
          className="reader-action"
          aria-label="返回顶部"
          onClick={() => scrollTo(0, 0)}
        >
          ↑
        </button>
      </div>
      <dialog ref={sheet} aria-label="章节导航" className="toc-sheet">
        <div className="reading-row">
          <strong>文章目录</strong>
          <button
            className="reader-action"
            onClick={() => sheet.current?.close()}
          >
            关闭
          </button>
        </div>
        {navigation()}
      </dialog>
      {saved && (
        <div className="resume-reading" role="status">
          <span>
            上次读到 {Math.round(saved.fraction * 100)}%　
            {items.find((i) => i.id === saved.anchor)?.label}
          </span>
          <button
            className="reader-action"
            onClick={() => {
              offer(null);
              try {
                localStorage.removeItem(key);
              } catch {}
              scrollTo(0, 0);
            }}
          >
            从头阅读
          </button>
          <button onClick={resume}>继续阅读</button>
        </div>
      )}
    </>
  );
}
