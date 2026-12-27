"use client";
import Hover from "./hover";
import Link from "next/link";
import { useState, useEffect } from "react";
import { ConnectionsPanel, type Connections } from "./links";
import "./knowledge.css";
export default function EditorLinks({ id }: { id: string }) {
  const [data, setData] = useState<Connections>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/v1/knowledge/connections/" + id, { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setData((await r.json()).data);
      })
      .catch(() => {
        if (!abort.signal.aborted) setError(true);
      });
    return () => abort.abort();
  }, [id]);
  return (
    <details className="kb-editor" open>
      <Hover />
      <summary>知识关联 · 已保存版本</summary>
      {data && <ConnectionsPanel data={data} />}
      {error && <small>关联加载失败，请刷新重试。</small>}
      <Link href={"/admin/knowledge?rootId=" + id}>查看关系图 →</Link>
    </details>
  );
}
