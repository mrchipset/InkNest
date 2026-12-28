"use client";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import type { Column } from "@/modules/content/series";
import { pathFor } from "@/modules/content/model";
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener("series-progress", refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener("series-progress", refresh);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    window.dispatchEvent(new Event("series-progress"));
  } catch {
    /* Reading remains available without storage. */
  }
}
function completed(raw: string | null) {
  try {
    const ids = JSON.parse(raw ?? "[]");
    return new Set<number>(
      Array.isArray(ids) ? ids.filter(Number.isSafeInteger) : [],
    );
  } catch {
    return new Set<number>();
  }
}
export function Chapters({
  group,
  current,
}: {
  group: Column;
  current?: number;
}) {
  const key = "inknest:series:" + group.id,
    recent = key + ":last";
  const last = Number(
    useSyncExternalStore(
      subscribe,
      () => read(recent),
      () => null,
    ),
  );
  const done = completed(
    useSyncExternalStore(
      subscribe,
      () => read(key),
      () => null,
    ),
  );
  useEffect(() => {
    if (current) write(recent, String(current));
  }, [current, recent]);
  const { items } = group,
    index = items.findIndex((p) => p.publicId === current);
  const count = items.filter((p) => done.has(p.publicId)).length;
  const resume =
    items.find((p) => p.publicId === last && !done.has(last)) ??
    items.find((p) => !done.has(p.publicId)) ??
    items[0];
  const prev = items[index - 1],
    next = items[index + 1];
  function toggle(id: number) {
    const updated = completed(read(key));
    if (updated.has(id)) updated.delete(id);
    else updated.add(id);
    write(key, JSON.stringify([...updated]));
  }
  const list = (
    <ol>
      {items.map((p, i) => (
        <li key={p.publicId}>
          <Link
            prefetch={false}
            aria-current={p.publicId === current ? "page" : undefined}
            href={pathFor(p.publicId)}
          >
            <span>{String(i + 1).padStart(2, "0")}</span>
            {p.title}
          </Link>
          <button
            type="button"
            aria-pressed={done.has(p.publicId)}
            aria-label={"第" + (i + 1) + "章已读"}
            onClick={() => toggle(p.publicId)}
          >
            {done.has(p.publicId) ? "✓ 已读" : "标为已读"}
          </button>
        </li>
      ))}
    </ol>
  );
  return (
    <div className="series-reader">
      {current && (
        <Link href={"/series/" + group.id}>专栏 · {group.title} ↗</Link>
      )}
      <div className="series-info">
        <span>
          已读 {count} / {items.length}
        </span>
        <progress aria-label="专栏阅读进度" value={count} max={items.length} />
        {current ? (
          <button
            aria-pressed={done.has(current)}
            onClick={() => toggle(current)}
          >
            {done.has(current) ? "✓ 本章已读" : "标记本章已读"}
          </button>
        ) : (
          <Link href={pathFor(resume.publicId)}>
            {count === items.length
              ? "重新阅读"
              : last || count
                ? "继续阅读"
                : "开始阅读"}{" "}
            →
          </Link>
        )}
      </div>
      {current ? (
        <>
          <details>
            <summary>
              专栏目录 · 第 {index + 1} 章，共 {items.length} 章
            </summary>
            {list}
          </details>
          <nav aria-label="专栏章节" className="ink-neighbors">
            {prev && (
              <Link href={pathFor(prev.publicId)}>
                <small>← 上一章</small>
                {prev.title}
              </Link>
            )}
            {next && (
              <Link href={pathFor(next.publicId)}>
                <small>下一章 →</small>
                {next.title}
              </Link>
            )}
          </nav>
        </>
      ) : (
        <>
          {list}
          <small>
            进度仅保存在此浏览器。
            {(last > 0 || count > 0) && (
              <button
                onClick={() => {
                  if (confirm("清除此专栏的阅读进度？")) {
                    write(key, null);
                    write(recent, null);
                  }
                }}
              >
                清除进度
              </button>
            )}
          </small>
        </>
      )}
    </div>
  );
}
