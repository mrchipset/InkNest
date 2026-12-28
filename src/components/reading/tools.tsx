"use client";
import { useEffect, useRef, useState } from "react";
import { Focus } from "./focus";
import {
  choices,
  defaults,
  preferences,
  type Preferences,
} from "@/modules/reading/preferences";
const key = "inknest:reader";
const labels = {
  size: "字号",
  width: "正文宽度",
  leading: "行距",
  font: "字体",
};
export default function ReadingTools() {
  const root = useRef<HTMLDivElement>(null),
    panel = useRef<HTMLDialogElement>(null);
  const [style, set] = useState(defaults);
  useEffect(() => {
    try {
      const saved = preferences(
        JSON.parse(localStorage.getItem(key) ?? "null"),
      );
      queueMicrotask(() => set(saved));
    } catch {}
  }, []);
  useEffect(() => {
    const main = root.current?.closest("main");
    if (!main) return;
    main.dataset.measure = style.width;
    main.dataset.font = style.font;
    main.dataset.leading = style.leading;
    main.style.setProperty(
      "--reader-size",
      style.size === "默认" ? "" : style.size,
    );
  }, [style]);
  function change(next: Preferences) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
  }
  return (
    <div className="reading-tools" ref={root}>
      <button type="button" onClick={() => panel.current?.showModal()}>
        <span aria-hidden="true">Aa　</span>阅读设置
      </button>
      <Focus />
      <dialog className="reading-settings" aria-label="阅读设置" ref={panel}>
        <div className="reading-row">
          <strong>阅读设置</strong>
          <button type="button" onClick={() => panel.current?.close()}>
            完成
          </button>
        </div>
        {(Object.keys(choices) as (keyof Preferences)[]).map((k) => (
          <fieldset key={k}>
            <legend>{labels[k]}</legend>
            {choices[k].map((option) => (
              <button
                type="button"
                key={option}
                aria-pressed={style[k] === option}
                onClick={() => change({ ...style, [k]: option })}
              >
                {option}
              </button>
            ))}
          </fieldset>
        ))}
        <button type="button" onClick={() => change(defaults)}>
          恢复默认
        </button>
        <button
          type="button"
          onClick={() => {
            if (!confirm("清除本浏览器中所有文章的阅读位置？")) return;
            try {
              for (const k of Object.keys(localStorage))
                if (k.startsWith("inknest:position:"))
                  localStorage.removeItem(k);
            } catch {}
            window.dispatchEvent(new Event("inknest-clear"));
          }}
        >
          清除阅读记录
        </button>
      </dialog>
    </div>
  );
}
