import Link from "next/link";
import type { seriesDirectory } from "@/modules/content/series";
export function Shelf({
  groups,
  home = false,
}: {
  groups: ReturnType<typeof seriesDirectory>;
  home?: boolean;
}) {
  const list = home ? groups.filter((g) => g.featured).slice(0, 6) : groups;
  if (!list.length) return null;
  return (
    <div className="series-shelf">
      {home && (
        <div className="shelf-heading">
          <h2 className="ink-heading">精选专栏</h2>
          <Link href="/series">全部专栏 →</Link>
        </div>
      )}
      <div className="series-grid">
        {list.map((g) => (
          <Link prefetch={false} key={g.id} href={"/series/" + g.id}>
            <small>
              专栏 {String(g.id).padStart(2, "0")} · {g.total} 篇
            </small>
            <h3>{g.title}</h3>
            {g.description && <p>{g.description}</p>}
            <span>查看目录 →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
