"use client";
import type { BlockNoteEditor } from "@blocknote/core";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Item } from "@/modules/knowledge/service";

export default function WikiMenu({ editor }: { editor: BlockNoteEditor }) {
  const [menu, set] = useState<{
    rows: Item[];
    index: number;
    x: number;
    y: number;
    choose: (item: Item) => void;
  }>();
  useEffect(() => {
    let timer: number, request: AbortController | undefined;
    function close() {
      clearTimeout(timer);
      request?.abort();
      set(undefined);
    }
    function update() {
      close();
      timer = window.setTimeout(async () => {
        const view = editor.prosemirrorView;
        if (!view.hasFocus() || view.composing) return;
        const { selection } = view.state;
        const { $from, empty, from } = selection;
        if (
          !empty ||
          $from.parent.type.spec.code ||
          $from.marks().some((m) => ["link", "code"].includes(m.type.name))
        )
          return;
        const match = /(?<![\\[])\[\[([^\]\n|[]{0,100})$/u.exec(
          $from.parent.textBetween(0, $from.parentOffset, "\n", "\n"),
        );
        if (!match) return;
        const controller = (request = new AbortController());
        try {
          const r = await fetch(
            "/api/v1/knowledge/search?type=note&q=" +
              encodeURIComponent(match[1]),
            { signal: controller.signal },
          );
          if (!r.ok) return;
          const rows: Item[] = (await r.json()).data.rows.slice(0, 6);
          if (controller.signal.aborted || !rows.length) return;
          const { left, bottom } = view.coordsAtPos(from);
          set({
            rows,
            index: 0,
            x: left,
            y: bottom,
            choose(item) {
              if (
                controller.signal.aborted ||
                view.state.selection !== selection
              )
                return;
              const tail = $from.parent.textBetween(
                $from.parentOffset,
                $from.parent.content.size,
              );
              const end = from + (tail.match(/^\]{1,2}/)?.[0].length ?? 0);
              const label = item.title.replace(/[\[\]\n]/g, " ").trim();
              const text =
                "[[#" + item.publicId + (label ? "|" + label : "") + "]]";
              close();
              view.dispatch(
                view.state.tr
                  .insertText(text, from - match[0].length, end)
                  .scrollIntoView(),
              );
              view.focus();
            },
          });
        } catch {
          /* Plain Markdown remains editable offline. */
        }
      }, 110);
    }
    const a = editor.onChange(update),
      b = editor.onSelectionChange(update);
    document.addEventListener("focusout", close);
    window.addEventListener("resize", close);
    return () => {
      a();
      b();
      close();
      document.removeEventListener("focusout", close);
      window.removeEventListener("resize", close);
    };
  }, [editor]);
  useEffect(() => {
    if (!menu) return;
    const el = editor.prosemirrorView.dom;
    function key(e: KeyboardEvent) {
      if (!menu || e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") set(undefined);
      else if (e.key === "Enter" || e.key === "Tab")
        menu.choose(menu.rows[menu.index]);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp")
        set({
          ...menu,
          index:
            (menu.index + (e.key === "ArrowDown" ? 1 : -1) + menu.rows.length) %
            menu.rows.length,
        });
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    el.addEventListener("keydown", key, true);
    return () => el.removeEventListener("keydown", key, true);
  }, [menu, editor]);
  return menu
    ? createPortal(
        <div
          className="slash-menu"
          role="listbox"
          aria-label="笔记链接"
          onMouseDown={(e) => e.preventDefault()}
          style={{
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 276)),
            top: Math.max(8, Math.min(menu.y + 6, window.innerHeight - 290)),
            maxHeight: "min(280px,80vh)",
          }}
        >
          {menu.rows.map((item, i) => (
            <button
              type="button"
              key={item.id}
              role="option"
              aria-selected={menu.index === i}
              onClick={() => menu.choose(item)}
            >
              {item.title}
              <span>#{item.publicId}</span>
            </button>
          ))}
        </div>,
        document.body,
      )
    : null;
}
