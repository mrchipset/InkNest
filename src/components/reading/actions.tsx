"use client";
import { useState, useRef, type ReactNode } from "react";
export function Expand({
  title,
  children,
}: {
  title: string;
  children: (full: boolean, button: ReactNode) => ReactNode;
}) {
  const [full, set] = useState(false),
    trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <div hidden={full}>
        {!full &&
          children(
            false,
            <button
              ref={trigger}
              aria-label={"全屏查看" + title}
              onClick={() => {
                set(true);
                dialog.current?.showModal();
              }}
            >
              全屏
            </button>,
          )}
      </div>
      <dialog
        ref={dialog}
        className="reader-full"
        aria-label={title + "预览"}
        onClose={() => {
          set(false);
          requestAnimationFrame(() =>
            trigger.current?.focus({ preventScroll: true }),
          );
        }}
      >
        {full &&
          children(
            true,
            <button onClick={() => dialog.current?.close()}>退出全屏</button>,
          )}
      </dialog>
    </>
  );
}
export function Copy({
  text,
  label,
}: {
  text: () => string | Promise<string>;
  label: string;
}) {
  const [status, set] = useState("");
  const timer = useRef<number>(0);
  return (
    <button
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(await text());
          set("已复制");
        } catch {
          set("复制失败");
        }
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => set(""), 1800);
      }}
    >
      {status || label}
    </button>
  );
}
