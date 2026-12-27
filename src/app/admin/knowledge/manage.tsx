"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "../posts/send";
import type { collection } from "@/modules/knowledge/collections";
import type { Item } from "@/modules/knowledge/service";
import { typeLabels } from "@/modules/content/model";

export function Reindex() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details className="kb-tools">
      <summary>索引维护</summary>
      <p>
        重新解析所有未删除内容的正文和链接，重建公开与后台搜索索引。期间可能短暂阻塞写入。
      </p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const result = await send("knowledge/reindex", "POST", {});
            setMessage("已更新 " + result.indexed + " 条内容");
          } catch (e) {
            setMessage((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        重建索引
      </button>{" "}
      <span role="status">{message}</span>
    </details>
  );
}
export function CollectionEditor({
  initial,
}: {
  initial?: ReturnType<typeof collection>;
}) {
  const router = useRouter();
  const [entries, setEntries] = useState(initial?.entries ?? []);
  const [hits, setHits] = useState<Item[]>([]);
  const [keyword, setKeyword] = useState("");
  const [message, say] = useState("");
  const [busy, setBusy] = useState(false);
  const route = "collections" + (initial ? "/" + initial.id : "");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function move(i: number, delta: number) {
    const copy = entries.slice();
    copy.splice(i, 1);
    copy.splice(i + delta, 0, entries[i]);
    setEntries(copy);
    say("顺序已修改，请保存成员");
  }
  return (
    <fieldset className="kb-manage" disabled={busy}>
      <h2>{initial ? "管理集合" : "新建集合"}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run(async () => {
            const saved = await send(route, initial ? "PATCH" : "POST", {
              title: data.get("title"),
              slug: data.get("slug"),
              description: data.get("description"),
              isPublic: data.has("isPublic"),
            });
            if (initial) {
              router.refresh();
              say("集合设置已保存");
              return;
            }
            router.push(
              "/admin/knowledge?view=collections&collection=" + saved.id,
            );
          });
        }}
      >
        <div className="pair">
          <label>
            集合名称
            <input
              required
              name="title"
              maxLength={80}
              defaultValue={initial?.title}
            />
          </label>
          <label>
            集合别名
            <input
              required
              name="slug"
              placeholder="例如 linux-notes"
              maxLength={120}
              defaultValue={initial?.slug}
            />
          </label>
        </div>
        <label>
          简介
          <input
            name="description"
            maxLength={500}
            defaultValue={initial?.description}
          />
        </label>
        <label>
          <input
            type="checkbox"
            name="isPublic"
            defaultChecked={initial?.isPublic}
          />{" "}
          公开集合名称、简介和已发布的公开文章
        </label>
        <button>{initial ? "保存集合设置" : "创建集合"}</button>
      </form>
      {initial && (
        <>
          <nav>
            {initial.isPublic && (
              <a
                href={"/collections?slug=" + encodeURIComponent(initial.slug)}
                target="_blank"
                rel="noreferrer"
              >
                查看公开集合 ↗
              </a>
            )}
            <button
              className="danger end"
              onClick={() => {
                if (confirm("仅删除集合，保留全部内容？"))
                  void run(async () => {
                    await send(route, "DELETE", {});
                    router.replace("/admin/knowledge?view=collections");
                    router.refresh();
                  });
              }}
            >
              删除集合
            </button>
          </nav>
          <h3>成员与顺序 · {entries.length} / 500</h3>
          <form
            className="kb-query"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const response = await fetch(
                  "/api/v1/knowledge/search?q=" + encodeURIComponent(keyword),
                );
                if (!response.ok) throw Error("搜索失败");
                const data = (await response.json()).data;
                setHits(data.rows);
                say(
                  data.total
                    ? "显示前 " + data.rows.length + " 条匹配内容"
                    : "没有匹配内容",
                );
              });
            }}
          >
            <input
              aria-label="查找集合成员"
              value={keyword}
              maxLength={100}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="查找文章、页面和笔记"
            />
            <button>查找</button>
          </form>
          {hits.map((h) => (
            <div className="kb-row" key={h.id}>
              <span>
                {h.title} · {typeLabels[h.type]} #{h.publicId}
              </span>
              <button
                disabled={
                  entries.length >= 500 || entries.some((e) => e.id === h.id)
                }
                onClick={() => {
                  setEntries([...entries, h]);
                  say("已添加，请保存成员");
                }}
              >
                添加
              </button>
            </div>
          ))}
          <ol>
            {entries.map((p, i) => (
              <li key={p.id}>
                <div className="kb-row">
                  <a href={"/admin/posts/" + p.id}>
                    {p.title} · #{p.publicId}
                  </a>
                  <nav>
                    <button disabled={!i} onClick={() => move(i, -1)}>
                      上移
                    </button>
                    <button
                      disabled={i === entries.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      下移
                    </button>
                    <button
                      onClick={() => {
                        setEntries(entries.filter((e) => e.id !== p.id));
                        say("已移除，请保存成员");
                      }}
                    >
                      移除
                    </button>
                  </nav>
                </div>
              </li>
            ))}
          </ol>
          <button
            onClick={() =>
              void run(async () => {
                await send(route + "/posts", "PUT", {
                  postIds: entries.map((e) => e.id),
                });
                say("成员顺序已保存");
              })
            }
          >
            保存成员
          </button>
        </>
      )}{" "}
      <span role="status">{message}</span>
    </fieldset>
  );
}
