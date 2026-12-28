"use client";
import { useEffect, useState } from "react";
export function Focus() {
  const [active, set] = useState(false);
  useEffect(() => {
    if (!active) return;
    function exit(e: KeyboardEvent) {
      if (e.key === "Escape" && !document.querySelector("dialog[open]"))
        set(false);
    }
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [active]);
  return (
    <button
      type="button"
      className="reader-focus"
      aria-pressed={active}
      onClick={() => set(!active)}
    >
      {active ? "退出专注" : "专注阅读"}
    </button>
  );
}
