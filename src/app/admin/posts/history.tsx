"use client";
import { useState } from "react";
import { send } from "./send";
import type { ContentBlock } from "@/modules/editor/blocks";
import { Blocks } from "../../blocks";
type Revision = {
  id: string;
  version: number;
  title: string;
  excerpt: string;
  createdAt: number;
  contentJson: ContentBlock[];
};
export default function History({
  id,
  version,
  disabled,
}: {
  id: string;
  version: number;
  disabled: boolean;
}) {
  const [items, setItems] = useState<Revision[]>([]);
  const [item, setItem] = useState<Revision>();
  const [error, setError] = useState("");
  const path = "posts/" + id + "/revisions";
  async function run(key?: string, restore = false) {
    try {
      if (restore) {
        if (
          !confirm("将历史标题、摘要与正文恢复为草稿，当前发布会撤回。继续？")
        )
          return;
        await send(path + "/" + key + "/restore", "POST", { version });
        location.reload();
        return;
      }
      const result = await (
        await fetch("/api/v1/" + path + (key ? "/" + key : ""))
      ).json();
      if (result.error) throw Error(result.error.message);
      if (key) setItem(result.data);
      else setItems(result.data);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <details
      className="history"
      onToggle={(e) => {
        if (e.currentTarget.open) void run();
      }}
    >
      <summary>历史版本</summary>
      {error && <p role="alert">{error}</p>}
      {!items.length && <small>暂无历史版本</small>}
      {items.map((r) => (
        <article key={r.id}>
          <span>
            v{r.version} · {r.title}
            <small>{new Date(r.createdAt).toLocaleString()}</small>
          </span>
          <button type="button" onClick={() => run(r.id)}>
            查看版本 {r.version}
          </button>
        </article>
      ))}
      {item && (
        <div className="reading">
          <h2>{item.title}</h2>
          {item.excerpt && <p>{item.excerpt}</p>}
          <Blocks rows={item.contentJson} />
          <button disabled={disabled} onClick={() => run(item.id, true)}>
            恢复为草稿
          </button>
        </div>
      )}
    </details>
  );
}
