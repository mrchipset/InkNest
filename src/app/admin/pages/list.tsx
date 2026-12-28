"use client";
import Link from "next/link";
import { useState } from "react";
import {
  statusLabels,
  visibilityLabels,
  contentPath,
} from "@/modules/content/model";
import type { listPages } from "@/modules/content/pages";
import { send } from "../posts/send";
import { useRouter } from "next/navigation";
export default function PageList({
  initial,
}: {
  initial: ReturnType<typeof listPages>;
}) {
  const router = useRouter();
  const [q, search] = useState(""),
    [busy, set] = useState(false),
    [error, say] = useState("");
  const rows = initial.filter((p) =>
    [p.title, p.slug].some((s) =>
      s.toLowerCase().includes(q.trim().toLowerCase()),
    ),
  );
  return (
    <fieldset className="bulk" disabled={busy}>
      <input
        type="search"
        aria-label="搜索页面"
        placeholder="按标题或别名搜索页面"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      {!rows.length && (
        <p>{q ? "没有匹配的页面" : "还没有页面，点击「新建页面」开始。"}</p>
      )}
      {rows.map((p) => (
        <article key={p.id}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Link href={"/admin/posts/" + p.id}>{p.title}</Link>
            <small>
              {statusLabels[p.status]} · {visibilityLabels[p.visibility]} ·{" "}
              {contentPath({ ...p, type: "page" })}
              {p.pageNav &&
                (p.status === "published" && p.visibility === "public"
                  ? " · 已加入导航"
                  : " · 公开发布后加入导航")}
            </small>
          </div>
          <nav>
            <Link href={"/admin/posts/" + p.id + "/preview"}>预览</Link>
            {p.status === "published" && p.visibility !== "private" && (
              <a
                href={contentPath({ ...p, type: "page" })}
                target="_blank"
                rel="noreferrer"
              >
                访问
              </a>
            )}
            <button
              className="danger"
              onClick={async () => {
                if (!confirm("将「" + p.title + "」移入回收站？")) return;
                set(true);
                try {
                  await send("posts/" + p.id, "DELETE", { version: p.version });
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
      ))}
    </fieldset>
  );
}
