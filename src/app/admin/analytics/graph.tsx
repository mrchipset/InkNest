"use client";
import { useState } from "react";
import type { report } from "@/modules/analytics/report";
type Rows = ReturnType<typeof report>["trends"];
const pairs = [
  [
    ["pv", "浏览量"],
    ["uv", "访客"],
  ],
  [
    ["agents", "AI Agent"],
    ["crawlers", "爬虫"],
  ],
  [
    ["markdown", "Markdown"],
    ["index", "llms.txt"],
  ],
] as const;
export default function Graph({ rows }: { rows: Rows }) {
  const [group, setGroup] = useState(0),
    [cursor, move] = useState(rows.length - 1);
  const index = Math.min(cursor, rows.length - 1),
    current = rows[index];
  const fields = pairs[group];
  const max = Math.max(
    1,
    ...rows.flatMap((row) => fields.map(([key]) => row[key])),
  );
  const x = (i: number) => (i * 900) / (rows.length - 1);
  const y = (n: number) => 176 - (160 * n) / max;
  const labels = rows.length === 7 ? 7 : 5;
  return (
    <section className="trend">
      <div className="dash-row">
        <h2>访问趋势</h2>
        <div className="seg">
          {["读者", "自动访问", "内容格式"].map((s, i) => (
            <button
              key={s}
              aria-pressed={i === group}
              onClick={() => setGroup(i)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="legend">
        <time>{current.day}</time>
        {fields.map(([key, label]) => (
          <span key={key}>
            {label} <strong>{current[key].toLocaleString("zh-CN")}</strong>
          </span>
        ))}
      </div>
      <div
        className="plot"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          move(
            Math.max(
              0,
              Math.min(
                rows.length - 1,
                Math.round(
                  ((e.clientX - box.left) / box.width) * (rows.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        <small>{max.toLocaleString("zh-CN")}</small>
        <small>0</small>
        <svg
          viewBox="0 0 900 190"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[16, 56, 96, 136, 176].map((n) => (
            <line
              key={n}
              x1={0}
              x2={900}
              y1={n}
              y2={n}
              stroke="currentColor"
              opacity=".13"
              strokeDasharray="4 4"
            />
          ))}
          <line
            x1={x(index)}
            x2={x(index)}
            y1={7}
            y2={180}
            stroke="currentColor"
            opacity=".35"
          />
          {fields.map(([key], i) => {
            const points = rows.map((r, j) => x(j) + "," + y(r[key])).join(" ");
            return (
              <g key={key} fill={i ? "var(--amber)" : "var(--jade)"}>
                {!i && (
                  <polygon
                    opacity=".08"
                    points={"0,176 " + points + " 900,176"}
                  />
                )}
                <polyline
                  vectorEffect="non-scaling-stroke"
                  stroke={i ? "var(--amber)" : "var(--jade)"}
                  strokeDasharray={i ? "6 5" : undefined}
                  fill="none"
                  strokeWidth={2.6}
                  points={points}
                />
                <circle cx={x(index)} cy={y(current[key])} r="5" />
              </g>
            );
          })}
        </svg>
        <input
          aria-label="查看每日数据"
          type="range"
          min="0"
          max={rows.length - 1}
          value={index}
          aria-valuetext={
            current.day + " " + fields.map(([k, l]) => l + current[k]).join(" ")
          }
          onChange={(e) => move(Number(e.target.value))}
        />
      </div>
      <div className="ticks">
        {Array.from({ length: labels }, (_, i) => {
          const day =
            rows[Math.round((i * (rows.length - 1)) / (labels - 1))].day;
          return <span key={day}>{day.slice(5)}</span>;
        })}
      </div>
    </section>
  );
}
