"use client";
import { useRouter } from "next/navigation";
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import type { tree, Folder } from "@/modules/knowledge/folders";
import { send } from "../posts/send";
type Move = { id: string; action: "move" | "place" };
export default function Folders({
  data: { folders, notes },
}: {
  data: ReturnType<typeof tree>;
}) {
  const router = useRouter();
  const dragging = useRef<Move | null>(null);
  const [moving, select] = useState<Move>(),
    [message, say] = useState(""),
    [busy, setBusy] = useState(false);
  async function run(command: object) {
    if (busy) return;
    setBusy(true);
    try {
      await send("knowledge/tree", "POST", command);
      select(undefined);
      router.refresh();
      say("目录已更新");
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function drag(e: DragEvent, m: Move) {
    e.dataTransfer.setData("application/x-inknest", JSON.stringify(m));
    dragging.current = m;
  }
  function branch(f?: Folder): ReactNode {
    const parentId = f?.id ?? null;
    const children = folders.filter((c) => c.parentId === parentId);
    const items = notes.filter((n) => n.parentId === parentId);
    return (
      <details key={parentId ?? "root"} open className="kb-folder">
        <summary
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const source = dragging.current;
            if (
              source &&
              e.dataTransfer.getData("application/x-inknest") ===
                JSON.stringify(source)
            )
              void run({ ...source, parentId });
          }}
        >
          <strong
            draggable={!!f}
            onDragStart={(e) => f && drag(e, { action: "move", id: f.id })}
          >
            {f?.name ?? "根目录"} · {items.length}
          </strong>
          <button
            onClick={() => {
              const name = prompt("新目录名称");
              if (name) void run({ action: "create", name, parentId });
            }}
          >
            ＋ 新建目录
          </button>
          {f && (
            <>
              <button
                onClick={() => {
                  const name = prompt("目录名称", f.name);
                  if (name) void run({ action: "rename", id: f.id, name });
                }}
              >
                改名
              </button>
              <button onClick={() => select({ action: "move", id: f.id })}>
                移动
              </button>
              {!items.length && !children.length && (
                <button
                  onClick={() => {
                    if (confirm("删除空目录？"))
                      void run({ action: "remove", id: f.id });
                  }}
                >
                  删除
                </button>
              )}
            </>
          )}
          {moving && moving.id !== parentId && (
            <button onClick={() => void run({ ...moving, parentId })}>
              移到这里
            </button>
          )}
        </summary>
        {children.map((c) => branch(c))}
        {items.map((n) => (
          <div
            className="kb-row"
            key={n.id}
            draggable
            onDragStart={(e) => drag(e, { action: "place", id: n.id })}
          >
            <a href={"/admin/posts/" + n.id}>
              {n.title} · #{n.publicId}
            </a>
            <button onClick={() => select({ action: "place", id: n.id })}>
              移动
            </button>
          </div>
        ))}
      </details>
    );
  }
  return (
    <>
      <p>拖动笔记或目录到目标目录名，也可以点「移动」后选择「移到这里」。</p>
      <fieldset
        onDragEnd={() => {
          dragging.current = null;
        }}
        disabled={busy}
        className="kb-manage"
      >
        {moving && <button onClick={() => select(undefined)}>取消移动</button>}
        <span role="status">{message}</span>
        {branch()}
      </fieldset>
    </>
  );
}
