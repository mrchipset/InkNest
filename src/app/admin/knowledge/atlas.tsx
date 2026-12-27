"use client";
import { useState } from "react";
import type { globalGraph } from "@/modules/knowledge/service";
export default function Atlas({
  data: { nodes, edges },
}: {
  data: ReturnType<typeof globalGraph>;
}) {
  const [focus, set] = useState(""),
    [q, query] = useState(""),
    [zoom, scale] = useState(1);
  if (!nodes.length) return <p>还没有私密笔记。新建笔记后可在这里查看关联。</p>;
  const links = edges.filter(
    (e) => !focus || e.source === focus || e.target === focus,
  );
  const near = new Set(links.flatMap((e) => [e.source, e.target]));
  const points = nodes.map((n, i) => {
    const a = i * 2.399963,
      r = 213 * Math.sqrt((i + 0.3) / nodes.length);
    return {
      ...n,
      x: 240 + r * Math.cos(a),
      y: 240 + r * Math.sin(a),
      active:
        (!focus || near.has(n.id) || n.id === focus) &&
        n.title.toLowerCase().includes(q.toLowerCase()),
    };
  });
  const index = new Map(points.map((p) => [p.id, p]));
  const current = index.get(focus);
  return (
    <>
      <h2>
        私密笔记 · {nodes.length} 篇 · {edges.length} 条引用
      </h2>
      <div className="kb-query">
        <input
          type="search"
          aria-label="在图谱中查找"
          placeholder="按标题高亮笔记"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <button
          onClick={() => {
            set("");
            query("");
            scale(1);
          }}
        >
          重置
        </button>
        <label>
          缩放
          <input
            aria-label="图谱缩放"
            type="range"
            min={1}
            max={5}
            step={0.25}
            value={zoom}
            onChange={(e) => scale(+e.target.value)}
          />
        </label>
      </div>
      {current ? (
        <nav>
          <strong>{current.title}</strong>
          <a href={"/admin/posts/" + focus}>编辑笔记</a>
          <a href={"?rootId=" + focus}>查看多层关系</a>
        </nav>
      ) : (
        <p>点击节点或标题，查看与它直接关联的笔记。</p>
      )}
      <div className="kb-map">
        <div style={{ overflow: "auto", maxHeight: 560 }}>
          <svg
            viewBox="0 0 480 480"
            aria-label="全部笔记关系"
            style={{ width: zoom * 100 + "%" }}
          >
            {links.map(({ source, target }) => {
              const a = index.get(source)!,
                b = index.get(target)!;
              return (
                <line
                  key={source + target}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="#568e85"
                  opacity={focus ? 0.9 : 0.35}
                />
              );
            })}
            {points.map((p) => (
              <a
                key={p.id}
                href={"?rootId=" + p.id}
                onClick={(e) => {
                  e.preventDefault();
                  set(p.id === focus ? "" : p.id);
                }}
                style={{ opacity: p.active ? 1 : 0.18 }}
              >
                <title>{p.title}</title>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={Math.max(3, Math.min(14, 110 / Math.sqrt(nodes.length)))}
                  fill={
                    focus === p.id
                      ? "#b4512d"
                      : near.has(p.id)
                        ? "#146b56"
                        : "#6c839b"
                  }
                />
                {(nodes.length <= 20 || focus === p.id) && (
                  <text
                    x={p.x}
                    y={p.y + 26}
                    fontSize="11"
                    textAnchor="middle"
                    fill="currentColor"
                  >
                    {p.title.slice(0, 7)}
                  </text>
                )}
              </a>
            ))}
          </svg>
        </div>
        <ol>
          {points
            .filter((p) => p.active)
            .map((p) => (
              <li key={p.id}>
                <a
                  href={"?rootId=" + p.id}
                  onClick={(e) => {
                    e.preventDefault();
                    set(p.id);
                  }}
                >
                  {p.title} · #{p.publicId}
                </a>
              </li>
            ))}
        </ol>
      </div>
    </>
  );
}
