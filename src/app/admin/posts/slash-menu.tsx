"use client";
import type { BlockNoteEditor } from "@blocknote/core";
import { callouts } from "@/modules/editor/callouts";
import { diagrams } from "@/modules/editor/diagram";
import {
  SuggestionMenu,
  filterSuggestionItems,
  getDefaultSlashMenuItems,
  type SuggestionMenuState,
  type DefaultSuggestionItem,
} from "@blocknote/core/extensions";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Props = {
  editor: BlockNoteEditor;
  upload: () => void;
  library: () => void;
};
const triggers = ["/", "／"];
const supported = new Set([
  "heading",
  "heading_2",
  "heading_3",
  "paragraph",
  "quote",
  "numbered_list",
  "bullet_list",
  "check_list",
  "code_block",
  "divider",
  "table",
  "image",
]);

export default function SlashMenu(props: Props) {
  const { editor } = props;
  const [state, setState] = useState<SuggestionMenuState>();
  useEffect(() => {
    const menu = editor.getExtension(SuggestionMenu);
    if (!menu) return;
    for (const triggerCharacter of triggers)
      menu.addSuggestionMenu({
        triggerCharacter,
        shouldOpen: (tr) => {
          const { $from } = tr.selection;
          // Leave paths, URLs, code and table cells alone.
          return (
            !$from.parent.type.spec.code &&
            editor.getTextCursorPosition().block.type !== "table" &&
            !/[\w:/／]$/.test($from.parent.textBetween(0, $from.parentOffset))
          );
        },
      });
    const unsubscribe = menu.store.subscribe(() => {
      const next = menu.store.state;
      setState(
        next?.show && triggers.includes(next.triggerCharacter)
          ? next
          : undefined,
      );
    });
    return () => {
      unsubscribe();
      for (const char of triggers) menu.removeSuggestionMenu(char);
    };
  }, [editor]);
  return state ? <Options key={state.query} {...props} state={state} /> : null;
}

function Options({
  editor,
  state,
  upload,
  library,
}: Props & { state: SuggestionMenuState }) {
  const menu = editor.getExtension(SuggestionMenu)!;
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [index, setIndex] = useState(0);
  const commands: DefaultSuggestionItem[] = getDefaultSlashMenuItems(editor)
    .filter((item) => supported.has(item.key))
    .map((item) =>
      item.key === "image"
        ? {
            ...item,
            title: "上传图片",
            aliases: ["image", "img", "图片", "上传"],
            onItemClick: upload,
          }
        : item,
    );
  commands.push({
    key: "image",
    title: "媒体库",
    aliases: ["media", "图片", "library"],
    onItemClick: library,
  });
  for (const { language, title, aliases, example } of diagrams) {
    commands.push({
      key: "code_block",
      title,
      aliases: [language, ...aliases],
      onItemClick: () => {
        const { block } = editor.getTextCursorPosition();
        const code = {
          type: "codeBlock" as const,
          props: { language },
          content: example,
        };
        const target =
          block.type === "paragraph" && !block.content.length
            ? editor.updateBlock(block, code)
            : editor.insertBlocks([code], block, "after")[0];
        editor.setTextCursorPosition(target, "end");
        editor.focus();
      },
    });
  }
  for (const [type, label, , , ...aliases] of callouts) {
    commands.push({
      key: "quote",
      title: label + "提示块",
      badge: "[!" + type + "]",
      aliases: ["callout", type, ...aliases],
      onItemClick: () => {
        const { block } = editor.getTextCursorPosition();
        const box = { type: "quote" as const, content: "[!" + type + "] " };
        const target =
          block.type === "paragraph" && !block.content.length
            ? editor.updateBlock(block, box)
            : editor.insertBlocks([box], block, "after")[0];
        editor.setTextCursorPosition(target, "end");
        editor.focus();
      },
    });
  }
  const items = filterSuggestionItems(commands, state.query.trim());
  function choose(item: DefaultSuggestionItem) {
    menu.clearQuery();
    menu.closeMenu();
    item.onItemClick();
  }
  useLayoutEffect(() => {
    const el = editor.domElement;
    if (!el) return;
    function keydown(e: KeyboardEvent) {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      )
        return;
      if (e.key === "Escape") menu.closeMenu();
      else if (!items.length) return;
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const step = e.key === "ArrowDown" ? 1 : -1;
        setIndex((i) => (i + step + items.length) % items.length);
      } else if (e.key === "Enter") choose(items[index]);
      else return;
      e.preventDefault();
      e.stopPropagation();
    }
    el.addEventListener("keydown", keydown, true);
    el.setAttribute("aria-controls", id);
    if (items.length)
      el.setAttribute("aria-activedescendant", id + "-" + index);
    return () => {
      el.removeEventListener("keydown", keydown, true);
      el.removeAttribute("aria-controls");
      el.removeAttribute("aria-activedescendant");
    };
  });
  useLayoutEffect(() => {
    const option = list.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]',
    );
    option?.scrollIntoView({ block: "nearest" });
  }, [index]);
  const pos = state.referencePos;
  const above =
    pos.top > window.innerHeight - pos.bottom &&
    window.innerHeight - pos.bottom < 315;
  const room = above ? pos.top : window.innerHeight - pos.bottom;
  return createPortal(
    <div
      ref={list}
      id={id}
      role="listbox"
      aria-label="插入命令"
      className="slash-menu"
      style={{
        left: Math.max(8, Math.min(pos.left, window.innerWidth - 276)),
        maxHeight: Math.min(300, Math.max(80, room - 14)),
        ...(above
          ? { bottom: window.innerHeight - pos.top + 6 }
          : { top: pos.bottom + 6 }),
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {!items.length && <small>没有匹配的命令，按 Esc 关闭</small>}
      {items.map((item, i) => (
        <button
          type="button"
          role="option"
          tabIndex={-1}
          aria-label={item.title}
          id={id + "-" + i}
          key={item.title}
          aria-selected={index === i}
          onClick={() => choose(item)}
        >
          {item.title}
          <span>{item.badge}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
}
