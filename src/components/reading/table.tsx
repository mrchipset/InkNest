"use client";
import { useRef, useEffect, useState, type ReactNode } from "react";
import { Expand, Copy } from "./actions";
export function Table({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, set] = useState(false);
  useEffect(() => {
    const node = box.current!;
    const resize = new ResizeObserver(() =>
      set(node.scrollWidth > node.clientWidth),
    );
    resize.observe(node);
    resize.observe(node.querySelector("table")!);
    return () => resize.disconnect();
  }, []);
  function text(md: boolean) {
    const table = box.current!.querySelector("table")!;
    const rows = Array.from(table.rows, (r) =>
      Array.from(r.cells, (c) => c.innerText.replace(/[\r\n\t]+/g, " ").trim()),
    );
    if (!md)
      return rows
        .map((r) => r.map((s) => (/^[=+@-]/.test(s) ? "'" + s : s)).join("\t"))
        .join("\n");
    if (!rows.length) return "";
    const width = Math.max(...rows.map((r) => r.length));
    if (!table.rows[0].querySelector("th")) rows.unshift(Array(width).fill(""));
    rows.splice(1, 0, Array(width).fill("---"));
    return rows
      .map(
        (row) =>
          "| " +
          row
            .map((s) => s.replaceAll("\\", "\\\\").replaceAll("|", "\\|"))
            .join(" | ") +
          " |",
      )
      .join("\n");
  }
  return (
    <Expand title="表格">
      {(_, open) => (
        <div className="reader-table">
          <div className="code-caption">
            <span>{wide ? "左右滑动查看" : "表格"}</span>
            <Copy label="复制 Markdown" text={() => text(true)} />
            <Copy label="复制 TSV" text={() => text(false)} />
            {open}
          </div>
          <div className="table-scroll" ref={box} tabIndex={0}>
            {children}
          </div>
        </div>
      )}
    </Expand>
  );
}
