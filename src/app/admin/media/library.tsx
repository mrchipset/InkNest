"use client";
import { useState, useEffect } from "react";
import { send } from "../posts/send";
import type { details } from "@/modules/media/service";
export type Picture = ReturnType<typeof details>;
export function upload(file: File, onProgress: (value: number) => void) {
  return new Promise<Picture>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const data = new FormData();
    data.append("file", file);
    request.open("POST", "/api/v1/media/upload");
    request.setRequestHeader("X-CMS-Request", "1");
    request.responseType = "json";
    request.timeout = 90000;
    request.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    request.onerror = request.ontimeout = () =>
      reject(Error("上传失败，请检查网络"));
    request.onload = () =>
      request.status === 200
        ? resolve(request.response.data)
        : reject(Error(request.response?.error?.message ?? "图片上传失败"));
    request.send(data);
  });
}
export const formats = "image/jpeg,image/png,image/webp,image/gif";
export default function Library({
  choose,
}: {
  choose?: (pic: Picture) => void;
}) {
  const [page, setPage] = useState(1),
    [q, setQ] = useState(""),
    [refresh, setRefresh] = useState(0);
  const [items, setItems] = useState<Picture[]>([]);
  const [compact, setCompact] = useState(false);
  const [total, setTotal] = useState(0),
    [message, setMessage] = useState(""),
    [progress, setProgress] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      "/api/v1/media?" +
        new URLSearchParams({ page: String(page), pageSize: "12", q }),
      { signal: controller.signal },
    )
      .then((r) => r.json())
      .then((result) => {
        if (!result.data) throw Error(result.error.message);
        setItems(result.data);
        setTotal(result.meta.total);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setMessage(e.message);
      });
    return () => controller.abort();
  }, [page, q, refresh]);
  async function action(pic: Picture, kind: string) {
    try {
      const path = "media/" + pic.id;
      if (kind === "refs") {
        const response = await fetch("/api/v1/" + path + "/references");
        const { data, error } = await response.json();
        if (error) throw Error(error.message);
        setMessage(
          data.length
            ? data
                .map(
                  (r: { title: string; revisionId: string | null }) =>
                    r.title + (r.revisionId ? "（历史）" : "（当前）"),
                )
                .join("、")
            : "没有正文或历史引用",
        );
        return;
      }
      if (kind === "delete") {
        if (!confirm("永久删除这张图片及其变体？")) return;
        await send(path, "DELETE", {});
        if (items.length === 1 && page > 1) setPage(page - 1);
      } else {
        const altText = prompt("插入图片时使用的说明", pic.altText);
        if (altText === null) return;
        await send(path, "PATCH", { altText });
      }
      setMessage("");
      setRefresh((n) => n + 1);
    } catch (e) {
      setMessage((e as Error).message);
    }
  }
  return (
    <div className="library">
      <nav>
        <button
          type="button"
          aria-pressed={!compact}
          onClick={() => setCompact(false)}
        >
          网格视图
        </button>
        <button
          type="button"
          aria-pressed={compact}
          onClick={() => setCompact(true)}
        >
          列表视图
        </button>
        <input
          aria-label="按文件名查找"
          type="search"
          placeholder="按文件名查找"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        {!choose && (
          <label>
            上传图片
            <input
              type="file"
              accept={formats}
              disabled={progress !== null}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  setProgress(0);
                  await upload(file, setProgress);
                  setPage(1);
                  setQ("");
                  setRefresh((n) => n + 1);
                  setMessage("已上传");
                } catch (e) {
                  setMessage((e as Error).message);
                } finally {
                  setProgress(null);
                }
              }}
            />
          </label>
        )}
      </nav>
      {progress !== null && <progress value={progress} max="100" />}
      <p role="status">{message}</p>
      <div className={compact ? "media-list" : "grid"}>
        {items.map((pic) => (
          <div key={pic.id} className="pic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pic.url + "?variant=thumb"}
              alt={pic.altText || pic.originalName}
            />
            <small>
              {pic.originalName} · {pic.width}×{pic.height}
            </small>
            {choose ? (
              <button type="button" onClick={() => choose(pic)}>
                插入
              </button>
            ) : (
              <nav>
                <button onClick={() => action(pic, "refs")}>引用</button>
                <button onClick={() => action(pic, "alt")}>说明</button>
                <button onClick={() => action(pic, "delete")}>删除</button>
                <a
                  href={pic.url + "?variant=original"}
                  download={pic.originalName}
                >
                  原图
                </a>
              </nav>
            )}
          </div>
        ))}
      </div>
      <nav>
        <button
          type="button"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          上一页
        </button>
        共 {total} 张
        <button
          type="button"
          disabled={page * 12 >= total}
          onClick={() => setPage(page + 1)}
        >
          下一页
        </button>
      </nav>
    </div>
  );
}
