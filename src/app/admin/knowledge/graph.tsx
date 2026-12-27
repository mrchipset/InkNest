import Link from "next/link";
import type { graph } from "@/modules/knowledge/service";
export default function Graph({
  data,
  depth,
}: {
  data: ReturnType<typeof graph>;
  depth: number;
}) {
  const count = data.nodes.length;
  const center = 240;
  const points = data.nodes.map((p, i) => {
    const angle =
      ((i - 1) * 2 * Math.PI) / Math.max(1, count - 1) - Math.PI / 2;
    const r = i ? 194 : 0;
    return {
      ...p,
      x: Math.round(center + r * Math.cos(angle)),
      y: Math.round(center + r * Math.sin(angle)),
      number: i + 1,
    };
  });
  const byId = new Map(points.map((p) => [p.id, p]));
  const url = (id: string, d = depth) =>
    "/admin/knowledge?rootId=" + id + "&depth=" + d;
  const root = points[0];
  return (
    <div>
      <nav aria-label="图谱深度">
        <strong>关联范围</strong>
        {[1, 2, 3].map((d) => (
          <Link
            key={d}
            aria-current={d === depth ? "page" : undefined}
            href={url(root.id, d)}
          >
            {d} 层
          </Link>
        ))}
      </nav>
      {count === 1 ? (
        <p>暂无关联。在正文中输入 [[标题]] 并保存后，图谱会自动更新。</p>
      ) : (
        <div className="kb-map">
          <svg
            viewBox="0 0 480 480"
            role="group"
            aria-label="知识关系图，箭头指向引用目标"
          >
            <defs>
              <marker
                id="kb-arrow"
                viewBox="0 0 10 10"
                markerWidth="7"
                markerHeight="7"
                refX="9"
                refY="5"
                orient="auto-start-reverse"
              >
                <path d="M0 0L10 5L0 10Z" fill="#578d80" />
              </marker>
            </defs>
            <circle
              cx={center}
              cy={center}
              r="194"
              fill="none"
              stroke="#8aaca780"
              strokeDasharray="4 6"
            />
            {data.edges.map((e) => {
              const a = byId.get(e.source)!,
                b = byId.get(e.target)!;
              const dx = b.x - a.x,
                dy = b.y - a.y;
              const f = (b.distance ? 18 : 29) / Math.hypot(dx, dy);
              return (
                <line
                  key={e.source + e.target}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x - dx * f}
                  y2={b.y - dy * f}
                  stroke="#578d80"
                  strokeWidth={2}
                  markerEnd="url(#kb-arrow)"
                />
              );
            })}
            {points.map((p) => (
              <a key={p.id} href={url(p.id)} aria-label={"聚焦 " + p.title}>
                <title>{p.title}</title>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p.distance ? 15 : 26}
                  fill={
                    ["#b4512d", "#146b56", "#376894", "#694c93"][p.distance]
                  }
                />
                <text
                  x={p.x}
                  y={p.y + 5}
                  textAnchor="middle"
                  fontSize="14"
                  fill="white"
                >
                  {p.number}
                </text>
              </a>
            ))}
          </svg>
          <ol>
            {points.map((p) => (
              <li key={p.id}>
                <Link href={url(p.id)}>{p.title}</Link>{" "}
                <small>{p.distance ? p.distance + " 层" : "当前文档"}</small>
              </li>
            ))}
          </ol>
        </div>
      )}
      {data.truncated && <small>仅展示部分关联，点击节点可继续探索。</small>}
    </div>
  );
}
