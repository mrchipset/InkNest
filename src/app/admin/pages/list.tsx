"use client";
import Link from "next/link";
import { useState, useRef } from "react";
import {
  statusLabels,
  visibilityLabels,
  contentPath,
} from "@/modules/content/model";
import type { listPages } from "@/modules/content/pages";
import { send } from "../posts/send";
import { useRouter } from "next/navigation";
type Pages = ReturnType<typeof listPages>;
export default function PageList({ initial }: { initial: Pages }) {
  const router = useRouter();
  const [pages, replace] = useState(initial),
    [q, search] = useState(""),
    [busy, set] = useState(false),
    [message, say] = useState("");
  const drag = useRef<string | null>(null);
  const rows = pages.filter((p) =>
    [p.title, p.slug].some((s) =>
      s.toLowerCase().includes(q.trim().toLowerCase()),
    ),
  );
  const sortable = !q.trim() && !busy;
  async function move(from: number, to: number) {
    if (!sortable || from === to || from < 0 || to < 0 || to >= pages.length)
      return;
    const next = pages.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    set(true);
    say("正在保存顺序…");
    try {
      await send("pages/order", "PUT", {
        previous: pages.map((p) => p.id),
        order: next.map((p) => p.id),
      });
      replace(next);
      say("顺序已保存");
    } catch (e) {
      say((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <fieldset className="bulk" disabled={busy}>
      <input
        type="search"
        aria-label="搜索页面"
        placeholder="按标题或别名搜索页面"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <p>
        <small>
          {q.trim()
            ? "清空搜索后可排序"
            : "拖动页面或使用箭头调整顺序，顶部导航中的自动链接会同步排序。"}
        </small>
      </p>
      <span role="status">{message}</span>
      {!rows.length && (
        <p>{q ? "没有匹配的页面" : "还没有页面，点击「新建页面」开始。"}</p>
      )}
      {rows.map((p, i) => {
        const href = contentPath({ ...p, type: "page" });
        return (
          <article
            key={p.id}
            draggable={sortable}
            style={{ cursor: sortable ? "grab" : undefined }}
            onDragStart={(e) => {
              drag.current = p.id;
              e.dataTransfer.setData("application/x-inknest-page", p.id);
            }}
            onDragEnd={() => {
              drag.current = null;
            }}
            onDragOver={(e) => {
              if (sortable && drag.current) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (
                drag.current ===
                e.dataTransfer.getData("application/x-inknest-page")
              )
                void move(
                  pages.findIndex((row) => row.id === drag.current),
                  i,
                );
            }}
          >
            <div style={{ minWidth: 140 }}>
              <Link draggable={false} href={"/admin/posts/" + p.id}>
                {p.title}
              </Link>
              <small>
                {statusLabels[p.status]} · {visibilityLabels[p.visibility]} ·{" "}
                {href}
                {p.pageNav &&
                  (p.status === "published" && p.visibility === "public"
                    ? " · 已加入导航"
                    : " · 公开发布后加入导航")}
              </small>
            </div>
            <nav>
              <button
                aria-label={"上移 " + p.title}
                disabled={!sortable || i === 0}
                onClick={() => void move(i, i - 1)}
              >
                ↑
              </button>
              <button
                aria-label={"下移 " + p.title}
                disabled={!sortable || i === pages.length - 1}
                onClick={() => void move(i, i + 1)}
              >
                ↓
              </button>
              <Link href={"/admin/posts/" + p.id + "/preview"}>预览</Link>
              {p.status === "published" && p.visibility !== "private" && (
                <a href={href} target="_blank" rel="noreferrer">
                  访问
                </a>
              )}
              <button
                className="danger"
                onClick={async () => {
                  if (!confirm("将「" + p.title + "」移入回收站？")) return;
                  set(true);
                  try {
                    await send("posts/" + p.id, "DELETE", {
                      version: p.version,
                    });
                    router.refresh();
                  } catch (e) {
                    say((e as Error).message);
                  } finally {
                    set(false);
                  }
                }}
              >
                移入回收站
              </button>
            </nav>
          </article>
        );
      })}
    </fieldset>
  );
}
