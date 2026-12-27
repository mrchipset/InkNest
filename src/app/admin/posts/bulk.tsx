"use client";
import { useState } from "react";
import Link from "next/link";
import {
  typeLabels,
  statusLabels,
  visibilityLabels,
} from "@/modules/content/model";
import type { browse } from "@/modules/content/service";
import Restore from "./restore";
import { send } from "./send";
export default function Bulk({
  data,
  trash,
}: {
  data: ReturnType<typeof browse>["data"];
  trash: boolean;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [done, setDone] = useState<string[]>([]);
  const rows = data.filter((p) => !done.includes(p.id));
  const action = trash ? "恢复到草稿" : "移入回收站";
  async function apply() {
    if (
      busy ||
      !selected.length ||
      !confirm("将选中的 " + selected.length + " 项" + action + "？")
    )
      return;
    setBusy(true);
    const failed: string[] = [],
      messages: string[] = [];
    for (const p of rows.filter((p) => selected.includes(p.id))) {
      try {
        await send(
          "posts/" + p.id + (trash ? "/restore" : ""),
          trash ? "POST" : "DELETE",
          { version: p.version },
        );
        setDone((old) => [...old, p.id]);
      } catch (e) {
        failed.push(p.id);
        messages.push(p.title + " · " + (e as Error).message);
      }
    }
    if (!failed.length) {
      location.reload();
      return;
    }
    setSelected(failed);
    setErrors(messages);
    setBusy(false);
  }
  return (
    <>
      <fieldset className="bulk" disabled={busy}>
        <nav>
          <label>
            <input
              type="checkbox"
              checked={rows.length > 0 && selected.length === rows.length}
              onChange={(e) =>
                setSelected(e.target.checked ? rows.map((p) => p.id) : [])
              }
            />{" "}
            本页全选
          </label>
          <button
            type="button"
            onClick={apply}
            disabled={busy || !selected.length}
          >
            {busy ? "处理中…" : "批量" + action + " (" + selected.length + ")"}
          </button>
        </nav>
        {errors.length > 0 && (
          <p role="alert">
            已完成 {done.length} 项，以下项目失败，请刷新检查。
            {errors.join("；")}
          </p>
        )}
        {rows.map((p) => (
          <article key={p.id}>
            <input
              type="checkbox"
              aria-label={"选择 " + p.title}
              checked={selected.includes(p.id)}
              onChange={(e) =>
                setSelected(
                  e.target.checked
                    ? [...selected, p.id]
                    : selected.filter((id) => id !== p.id),
                )
              }
            />
            <div>
              <small>
                {typeLabels[p.type]} · {statusLabels[p.status]} ·{" "}
                {visibilityLabels[p.visibility]} · #{p.publicId}
              </small>
              {trash ? (
                p.title
              ) : (
                <Link prefetch={false} href={"/admin/posts/" + p.id}>
                  {p.title}
                </Link>
              )}
            </div>
            {trash ? (
              <Restore id={p.id} version={p.version} />
            ) : (
              <Link prefetch={false} href={"/admin/posts/" + p.id + "/preview"}>
                预览
              </Link>
            )}
          </article>
        ))}
      </fieldset>
    </>
  );
}
