"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";

export default function CodeSample({
  language,
  children,
}: {
  language: string;
  children: ReactNode;
}) {
  const code = useRef<HTMLElement>(null);
  const [status, setStatus] = useState("复制代码");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code.current!.textContent ?? "");
      setStatus("已复制");
    } catch {
      setStatus("请手动复制");
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus("复制代码"), 1800);
  }
  return (
    <div className="code-sample">
      <div className="code-caption">
        <span>{language === "text" ? "纯文本" : language}</span>
        <button type="button" aria-live="polite" onClick={copy}>
          {status}
        </button>
      </div>
      <pre>
        <code ref={code}>{children}</code>
      </pre>
    </div>
  );
}
