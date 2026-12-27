"use client";
import { useRef, useState, type ReactNode } from "react";
export default function ImageZoom({
  url,
  caption,
  children,
}: {
  url: string;
  caption: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={children ? "zoom-image" : "zoom-button"}
        aria-label="放大图片"
        onMouseDown={(e) => {
          if (!children) e.preventDefault();
        }}
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        {children ?? "放大图片"}
      </button>
      <dialog
        className="zoom-view"
        ref={ref}
        aria-label="图片预览"
        onClose={() => setOpen(false)}
        onClick={() => ref.current?.close()}
      >
        <button type="button">关闭预览</button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {open && <img src={url} alt={caption} />}
      </dialog>
    </>
  );
}
