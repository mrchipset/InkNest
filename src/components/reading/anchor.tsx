"use client";
import { useState } from "react";
export function Anchor({ id }: { id: string }) {
  const [label, set] = useState("复制章节链接");
  return (
    <button
      className="section-copy"
      aria-label={label}
      title={label}
      onClick={async () => {
        const url = new URL(location.href);
        url.hash = id;
        try {
          await navigator.clipboard.writeText(url.href);
          set("已复制");
        } catch {
          location.hash = id;
          set("请复制地址栏链接");
        }
        setTimeout(() => set("复制章节链接"), 1600);
      }}
    >
      {label === "复制章节链接" ? "#" : label}
    </button>
  );
}
