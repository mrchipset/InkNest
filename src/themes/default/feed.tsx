import Link from "next/link";
import { pathFor } from "@/modules/content/model";
import type { catalog, paginate, Topic } from "@/modules/content/catalog";
type Kind = "tags" | "categories";
export function topicsPath(kind: Kind, slug: string) {
  return "/" + kind + "?slug=" + encodeURIComponent(slug);
}
export function Topics({ kind, items }: { kind: Kind; items: Topic[] }) {
  return (
    <div className={"ink-" + kind}>
      {items.map((t) => (
        <Link prefetch={false} key={t.slug} href={topicsPath(kind, t.slug)}>
          {kind === "tags" ? "# " : ""}
          {t.name} <small>{t.count}</small>
        </Link>
      ))}
    </div>
  );
}
export function Sidebar({ data }: { data: ReturnType<typeof catalog> }) {
  return (
    <aside>
      {(["categories", "tags"] as const).map(
        (kind) =>
          data[kind].length > 0 && (
            <div className="ink-panel" key={kind}>
              <h2>
                <Link href={"/" + kind}>
                  {kind === "tags" ? "热门标签" : "文章分类"} ↗
                </Link>
              </h2>
              <Topics
                kind={kind}
                items={data[kind].slice(0, kind === "tags" ? 16 : 6)}
              />
            </div>
          ),
      )}
    </aside>
  );
}
export function Feed({
  data,
  base,
}: {
  data: ReturnType<typeof paginate>;
  base: string;
}) {
  const url = (n: number) =>
    base + (base.includes("?") ? "&" : "?") + "page=" + n;
  return (
    <>
      {data.rows.length === 0 && <p>暂无文章</p>}
      {data.rows.map((e) => (
        <div key={e.publicId} className="ink-entry">
          <div className="ink-meta">
            <time>{e.date}</time> · {e.minutes} 分钟阅读{" "}
            {e.categories.map((t) => (
              <Link key={t.slug} href={topicsPath("categories", t.slug)}>
                {t.name}
              </Link>
            ))}
          </div>
          <h3>
            <Link prefetch={false} href={pathFor(e.publicId)}>
              {e.title}
            </Link>
          </h3>
          {e.blurb && <p>{e.blurb}</p>}
          <div className="ink-keywords">
            {e.tags.map((t) => (
              <Link
                prefetch={false}
                key={t.slug}
                href={topicsPath("tags", t.slug)}
              >
                # {t.name}
              </Link>
            ))}
          </div>
        </div>
      ))}
      {data.pages > 1 && (
        <nav className="ink-pages" aria-label="翻页">
          {data.page > 1 && <Link href={url(data.page - 1)}>← 上一页</Link>}
          <span>
            {data.page} / {data.pages}
          </span>
          {data.page < data.pages && (
            <Link href={url(data.page + 1)}>下一页 →</Link>
          )}
        </nav>
      )}
    </>
  );
}
