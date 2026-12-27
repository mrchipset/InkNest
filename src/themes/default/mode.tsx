"use client";
import { useState } from "react";
const modes = [
  { id: "system", label: "跟随系统", path: "M3 4h18v13H3zM12 17v4M8 21h8" },
  {
    id: "light",
    label: "浅色",
    path: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  },
  { id: "dark", label: "深色", path: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z" },
];
export function Mode({ initial }: { initial?: string }) {
  const [index, setIndex] = useState(
    Math.max(
      0,
      modes.findIndex((m) => m.id === initial),
    ),
  );
  const next = (index + 1) % modes.length;
  const label = "当前" + modes[index].label + "，切换到" + modes[next].label;
  return (
    <button
      className="ink-icon"
      data-mode={modes[index].id}
      title={label}
      aria-label={label}
      onClick={() => {
        document.cookie =
          "ink_mode=" +
          modes[next].id +
          "; Path=/; Max-Age=31536000; SameSite=Lax";
        setIndex(next);
      }}
    >
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <path d={modes[index].path} />
      </svg>
    </button>
  );
}
