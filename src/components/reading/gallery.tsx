"use client";
import { useRef, useState, type ReactNode } from "react";
import "./gallery.css";
type Photo = { url: string; caption: string };
type Point = { x: number; y: number };
const initial = { x: 0, y: 0, scale: 1 };
function pinch(points: Map<number, Point>) {
  const [a, b] = points.values();
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
}
export default function ImageZoom({
  url,
  caption,
  children,
}: {
  url: string;
  caption: string;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [photos, load] = useState<Photo[]>([]),
    [index, select] = useState(0);
  const [view, transform] = useState(initial);
  const points = useRef(new Map<number, Point>());
  const current = photos[index];
  const step = (delta: number) => {
    select((index + delta + photos.length) % photos.length);
    transform(initial);
    points.current.clear();
  };
  function zoom(factor: number) {
    transform((v) => {
      const scale = Math.max(1, Math.min(8, v.scale * factor));
      return scale === 1
        ? initial
        : { scale, x: (v.x * scale) / v.scale, y: (v.y * scale) / v.scale };
    });
  }
  return (
    <>
      <button
        type="button"
        className={children ? "zoom-image" : "zoom-button"}
        aria-label="放大图片"
        onMouseDown={(e) => {
          if (!children) e.preventDefault();
        }}
        onClick={(e) => {
          const list = Array.from(
            e.currentTarget
              .closest(".reading")
              ?.querySelectorAll<HTMLImageElement>(".zoom-image img") ?? [],
          );
          const n = list.findIndex((el) => e.currentTarget.contains(el));
          load(
            n < 0
              ? [{ url, caption }]
              : list.map((el) => ({ url: el.src, caption: el.alt })),
          );
          select(Math.max(0, n));
          transform(initial);
          dialog.current?.showModal();
        }}
      >
        {children ?? "放大图片"}
      </button>
      <dialog
        className="reader-lightbox"
        ref={dialog}
        aria-label="图片预览"
        onClose={() => {
          load([]);
          points.current.clear();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "+") zoom(1.25);
          if (e.key === "-") zoom(0.8);
        }}
      >
        {current && (
          <>
            <div className="photo-head">
              <span>
                {index + 1} / {photos.length}
              </span>
              <button type="button" aria-label="缩小" onClick={() => zoom(0.8)}>
                −
              </button>
              <button
                type="button"
                aria-label="还原图片"
                onClick={() => transform(initial)}
              >
                {Math.round(view.scale * 100)}%
              </button>
              <button
                type="button"
                aria-label="放大一级"
                onClick={() => zoom(1.25)}
              >
                ＋
              </button>
              <a href={current.url} target="_blank" rel="noreferrer">
                查看大图
              </a>
              <button type="button" onClick={() => dialog.current?.close()}>
                关闭预览
              </button>
            </div>
            <div
              className="photo-surface"
              onWheel={(e) => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
              onDoubleClick={() =>
                view.scale === 1 ? zoom(2) : transform(initial)
              }
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
              }}
              onPointerMove={(e) => {
                const map = points.current,
                  prev = map.get(e.pointerId);
                if (!prev) return;
                const distance = pinch(map),
                  x = e.clientX,
                  y = e.clientY;
                map.set(e.pointerId, { x, y });
                if (distance > 0) zoom(pinch(map) / distance);
                else if (map.size === 1) {
                  const box = e.currentTarget.getBoundingClientRect();
                  transform((v) => {
                    const limitX = ((v.scale - 1) * box.width) / 2,
                      limitY = ((v.scale - 1) * box.height) / 2;
                    return {
                      ...v,
                      x: Math.min(limitX, Math.max(-limitX, v.x + x - prev.x)),
                      y: Math.min(limitY, Math.max(-limitY, v.y + y - prev.y)),
                    };
                  });
                }
              }}
              onLostPointerCapture={(e) => points.current.delete(e.pointerId)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={current.caption}
                src={current.url}
                draggable={false}
                style={{
                  transform:
                    "translate(" +
                    view.x +
                    "px," +
                    view.y +
                    "px) scale(" +
                    view.scale +
                    ")",
                }}
              />
            </div>
            <div className="photo-foot">
              {photos.length > 1 && (
                <button type="button" onClick={() => step(-1)}>
                  上一张
                </button>
              )}
              <span aria-live="polite">{current.caption}</span>
              {photos.length > 1 && (
                <button type="button" onClick={() => step(1)}>
                  下一张
                </button>
              )}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
