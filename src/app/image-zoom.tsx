"use client";
import { useRef, type ReactNode } from "react";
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
  return (
    <>
      <button
        type="button"
        className={children ? "zoom-image" : "zoom-button"}
        aria-label="放大图片"
        onClick={() => ref.current?.showModal()}
      >
        {children ?? "放大图片"}
      </button>
      <dialog
        className="zoom-view"
        ref={ref}
        aria-label="图片预览"
        onClick={() => ref.current?.close()}
      >
        <button type="button">关闭预览</button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={caption} />
      </dialog>
    </>
  );
}
