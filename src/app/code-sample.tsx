"use client";
import { useEffect, useRef, useState, useMemo, type ReactNode } from "react";
import { info, tokensByLine } from "@/modules/reading/code";
import { Expand, Copy } from "@/components/reading/actions";
export function CodeTabs({
  children,
  names,
}: {
  children: ReactNode[];
  names: string[];
}) {
  const [active, set] = useState(0);
  useEffect(() => {
    function reveal() {
      const target = document.getElementById(location.hash.slice(1));
      const panel = target?.closest<HTMLElement>("[data-sample]");
      if (panel && panel.parentElement === root.current) {
        set(Number(panel.dataset.sample));
        requestAnimationFrame(() => target?.scrollIntoView());
      }
    }
    const frame = requestAnimationFrame(reveal);
    window.addEventListener("hashchange", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", reveal);
    };
  }, []);
  const root = useRef<HTMLDivElement>(null);
  return (
    <div ref={root} className="code-tabs">
      <div className="sample-tabs">
        {names.map((name, i) => (
          <button key={i} aria-pressed={i === active} onClick={() => set(i)}>
            {name}
          </button>
        ))}
      </div>
      {children.map((child, i) => (
        <div data-sample={i} key={i} hidden={active !== i}>
          {child}
        </div>
      ))}
    </div>
  );
}
export default function CodeSample({
  language,
  source,
  tokens,
  anchor,
}: {
  language: string;
  source: string;
  anchor: string;
  tokens: Parameters<typeof tokensByLine>[1];
}) {
  const meta = info(language);
  const rows = useMemo(() => tokensByLine(source, tokens), [source, tokens]);
  const [numbers, toggle] = useState(true),
    [wrapped, wrap] = useState(false),
    [expanded, expand] = useState(false);
  const [notice, say] = useState("");
  const long = rows.length > 32;
  useEffect(() => {
    function reveal() {
      const target = document.getElementById(location.hash.slice(1));
      if (target && target.id.startsWith(anchor + "-L")) {
        expand(true);
        requestAnimationFrame(() => target.scrollIntoView({ block: "center" }));
      }
    }
    const frame = requestAnimationFrame(reveal);
    window.addEventListener("hashchange", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", reveal);
    };
  }, [anchor]);
  return (
    <Expand title="代码">
      {(full, open) => (
        <div
          className="code-sample"
          data-wrap={wrapped}
          data-numbers={numbers}
          data-collapse={long && !expanded && !full}
        >
          <div className="code-caption">
            <span>
              {meta.file && meta.file + " · "}
              {meta.language === "text" ? "纯文本" : meta.language} ·{" "}
              {rows.length} 行
            </span>
            <button aria-pressed={numbers} onClick={() => toggle(!numbers)}>
              行号
            </button>
            <button aria-pressed={wrapped} onClick={() => wrap(!wrapped)}>
              换行
            </button>
            <Copy text={() => source} label="复制代码" />
            {open}
          </div>
          {notice && <small role="status">{notice}</small>}
          <pre>
            <code>
              {rows.map((row, i) => {
                const id = anchor + "-L" + (i + 1);
                const mark = meta.lines.some(
                  ([a, b = a]) => a <= i + 1 && i + 1 <= b,
                );
                const diff = meta.language === "diff" ? row[0]?.text[0] : "";
                return (
                  <span
                    key={id}
                    className="code-line"
                    id={id}
                    data-mark={mark}
                    data-diff={diff}
                  >
                    <a
                      className="line-link"
                      href={"#" + id}
                      aria-label={"复制第 " + (i + 1) + " 行链接"}
                      data-line={i + 1}
                      onClick={async (e) => {
                        e.preventDefault();
                        const href = e.currentTarget.href;
                        try {
                          await navigator.clipboard.writeText(href);
                          say("已复制第 " + (i + 1) + " 行链接");
                        } catch {
                          location.hash = id;
                          say("请复制地址栏链接");
                        }
                        setTimeout(() => say(""), 1800);
                      }}
                    />
                    {row.map(({ className, text }, j) =>
                      className ? (
                        <span key={j} className={className}>
                          {text}
                        </span>
                      ) : (
                        text
                      ),
                    )}
                    {i < rows.length - 1 && (
                      <span className="line-break">{"\n"}</span>
                    )}
                  </span>
                );
              })}
            </code>
          </pre>
          {long && !full && (
            <button
              className="expand-code"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? "收起代码" : "展开全部 " + rows.length + " 行"}
            </button>
          )}
        </div>
      )}
    </Expand>
  );
}
