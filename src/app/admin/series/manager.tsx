"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { manageSeries } from "@/modules/content/series";
import { statusLabels, visibilityLabels } from "@/modules/content/model";
import { send } from "../posts/send";
type Data = ReturnType<typeof manageSeries>;
export default function Manager({
  choices,
  groups,
  current,
}: Data & { current?: Data["groups"][number] }) {
  const router = useRouter();
  const [ids, setIds] = useState(current?.ids ?? []),
    [q, search] = useState(""),
    [busy, setBusy] = useState(false),
    [error, say] = useState("");
  const posts = new Map(choices.map((p) => [p.id, p]));
  const selected = new Set(ids);
  const matches = choices.filter(
    (p) =>
      !p.deletedAt &&
      (!p.owner || p.owner === current?.id) &&
      !selected.has(p.id) &&
      (p.title + " " + p.publicId)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function move(i: number, to: number) {
    const next = ids.slice();
    next.splice(to, 0, ...next.splice(i, 1));
    setIds(next);
  }
  async function save(form?: FormData) {
    if (!form && !confirm("确认删除专栏？文章会保留。")) return;
    setBusy(true);
    say("");
    const key = current ? { id: current.id, version: current.version } : {};
    try {
      const result = await send(
        "series",
        "POST",
        form
          ? {
              ...key,
              action: current ? "update" : "create",
              title: form.get("title"),
              description: form.get("description"),
              published: form.has("published"),
              featured: form.has("featured"),
              rank: Number(form.get("rank")),
              ids,
            }
          : { ...key, action: "delete" },
      );
      if (result.id !== current?.id)
        router.replace("/admin/series" + (result.id ? "?id=" + result.id : ""));
      router.refresh();
    } catch (e) {
      say((e as Error).message);
      setBusy(false);
    }
  }
  function name(id: string) {
    const p = posts.get(id);
    return p ? (
      <span>
        {p.title}{" "}
        <small>
          #{p.publicId} ·{" "}
          {p.deletedAt
            ? "回收站"
            : statusLabels[p.status] + " · " + visibilityLabels[p.visibility]}
        </small>
      </span>
    ) : (
      <span>不可用文章</span>
    );
  }
  return (
    <div className="series-editor">
      <aside>
        <Link href="/admin/series" aria-current={!current ? "page" : undefined}>
          ＋ 新建专栏
        </Link>
        {groups.map((g) => (
          <Link
            key={g.id}
            href={"/admin/series?id=" + g.id}
            aria-current={g.id === current?.id ? "page" : undefined}
          >
            {g.title}
            <small>
              {g.ids.length} 篇 ·{" "}
              {g.published ? (g.featured ? "首页推荐" : "公开") : "草稿"}
            </small>
          </Link>
        ))}
      </aside>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(new FormData(e.currentTarget));
        }}
      >
        <fieldset disabled={busy}>
          <label>
            专栏名称
            <input
              name="title"
              required
              maxLength={80}
              defaultValue={current?.title}
            />
          </label>
          <label>
            简介
            <textarea
              name="description"
              maxLength={500}
              rows={3}
              defaultValue={current?.description}
            />
          </label>
          <div className="series-row">
            <label>
              排序（数字越小越靠前）{" "}
              <input
                name="rank"
                type="number"
                required
                min={0}
                max={9999}
                defaultValue={current?.rank ?? 100}
              />
            </label>
            <label>
              <input
                type="checkbox"
                name="published"
                defaultChecked={current?.published}
              />{" "}
              公开专栏
            </label>
            <label>
              <input
                type="checkbox"
                name="featured"
                defaultChecked={current?.featured}
              />{" "}
              首页推荐
            </label>
          </div>
          <small>
            至少有一篇公开文章才会展示。首页按排序展示前 6 个推荐专栏。
          </small>
          <h2>章节顺序 · {ids.length}</h2>
          {ids.map((id, i) => (
            <div className="series-row" key={id}>
              {i + 1}. {name(id)}
              <button
                type="button"
                disabled={!i}
                aria-label={"上移第" + (i + 1) + "章"}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === ids.length - 1}
                aria-label={"下移第" + (i + 1) + "章"}
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => setIds(ids.filter((v) => v !== id))}
              >
                移除
              </button>
            </div>
          ))}
          <input
            type="search"
            placeholder="按标题或编号查找未归入其他专栏的文章"
            aria-label="查找文章"
            value={q}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
          <div className="series-matches">
            {matches.map((p) => (
              <div key={p.id} className="series-row">
                {name(p.id)}
                <button type="button" onClick={() => setIds([...ids, p.id])}>
                  加入
                </button>
              </div>
            ))}
            {!matches.length && "没有可加入的文章"}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="series-row">
            <button className="action" type="submit">
              {busy ? "处理中…" : "保存专栏"}
            </button>
            {current?.published &&
              current.ids.some((id) => {
                const p = posts.get(id);
                return (
                  p &&
                  !p.deletedAt &&
                  p.status === "published" &&
                  p.visibility === "public"
                );
              }) && (
                <Link target="_blank" href={"/series/" + current.id}>
                  查看专栏 ↗
                </Link>
              )}
            {current && (
              <button type="button" onClick={() => save()}>
                删除专栏
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </div>
  );
}
