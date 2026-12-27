import Link from "next/link";
import type { connections } from "@/modules/knowledge/service";
export type Connections = ReturnType<typeof connections>;
export function CreateTarget({
  label,
  ambiguous,
}: {
  label: string;
  ambiguous: number;
}) {
  if (ambiguous)
    return (
      <Link href={"/admin/knowledge?q=" + encodeURIComponent(label)}>
        同名 · 用 #编号区分
      </Link>
    );
  if (/^#\d+$/.test(label)) return <span>未找到该编号</span>;
  return (
    <Link href={"/admin/posts/new?note=" + encodeURIComponent(label)}>
      创建私密笔记
    </Link>
  );
}
export function ConnectionsPanel({ data }: { data: Connections }) {
  return (
    <div className="kb-links">
      <div>
        <h3>出站链接 · {data.links.length}</h3>
        {data.links.length === 0 && (
          <small>输入 [[标题]] 建立关联，保存后显示。</small>
        )}
        {data.links.map((l) => (
          <div key={l.label}>
            {l.id ? (
              <Link href={"/admin/posts/" + l.id}>
                {l.title} · #{l.publicId}
              </Link>
            ) : (
              <>
                {l.label} · <CreateTarget {...l} />
              </>
            )}
          </div>
        ))}
      </div>
      <div>
        <h3>反向链接 · {data.backlinks.length}</h3>
        {!data.backlinks.length && <small>还没有其他内容引用这篇文档。</small>}
        {data.backlinks.map((p) => (
          <div key={p.id}>
            <Link href={"/admin/posts/" + p.id}>
              {p.title} · #{p.publicId}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
