import { createExtension } from "@blocknote/core";
import type { ResolvedPos, Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { backticks, imageSource, inlineTokens, tableSource } from "./markdown";
import { codeDecorations } from "./code";
import { callout } from "./callouts";

function quoteText(node: PMNode) {
  return node.textBetween(0, node.content.size, "", "\n");
}

function blockDecorations({ doc, selection }: EditorState, focused: boolean) {
  const result: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name === "codeBlock")
      result.push(...codeDecorations(node, pos));
    if (node.type.name !== "quote") return !node.isTextblock;
    const box = callout(quoteText(node));
    if (!box) return false;
    const start = pos + 1;
    const active = focused && selection.$from.parent === node;
    if (box.fold) {
      const closed = box.fold === "-";
      if (closed && !active && box.end < node.content.size)
        result.push(
          Decoration.inline(start + box.end, start + node.content.size, {
            class: "callout-syntax",
          }),
        );
      result.push(
        Decoration.widget(
          start,
          (view, getPos) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "callout-toggle";
            button.textContent = closed ? "▸" : "▾";
            button.setAttribute(
              "aria-label",
              closed ? "展开提示块" : "折叠提示块",
            );
            button.onclick = () => {
              const pos = getPos();
              if (pos == null || !view.editable) return;
              const at = pos + box.foldOffset;
              view.dispatch(
                view.state.tr.insertText(closed ? "+" : "-", at, at + 1),
              );
            };
            return button;
          },
          {
            side: -4,
            key: "fold:" + box.fold + box.foldOffset,
            stopEvent: () => true,
            ignoreSelection: true,
          },
        ),
      );
    }
    result.push(
      Decoration.node(pos, pos + node.nodeSize, {
        class: "callout",
        "data-tone": box.tone,
        "data-icon": box.icon,
      }),
    );
    if (!active && box.start === box.end)
      result.push(
        Decoration.widget(
          start,
          () => {
            const el = document.createElement("span");
            el.className = "callout-title";
            el.textContent = box.label;
            return el;
          },
          { key: "label:" + box.label, side: -1, marks: [] },
        ),
      );
    if (!active)
      result.push(
        Decoration.inline(start, start + box.start, {
          class: "callout-syntax",
        }),
      );
    if (box.end > box.start)
      result.push(
        Decoration.inline(start + box.start, start + box.end, {
          class: "callout-title",
        }),
      );
    if (active)
      node.forEach((child, offset) => {
        if (child.type.name === "hardBreak")
          result.push(marker(start + offset + 1, -2, "> ", "prefix"));
      });
    return false;
  });
  return result;
}

function marker(position: number, side: number, text: string, kind = "inline") {
  return Decoration.widget(
    position,
    () => {
      const el = document.createElement(kind === "block" ? "pre" : "span");
      el.className = "md-marker md-" + kind;
      el.setAttribute("aria-hidden", "true");
      el.textContent = text;
      return el;
    },
    { key: kind + side + ":" + text, side, marks: [], ignoreSelection: true },
  );
}

function ordinal(pos: ResolvedPos) {
  const group = pos.node(-2);
  let index = pos.index(-2),
    offset = 0;
  while (index >= 0) {
    const item = group.child(index--).firstChild;
    if (item?.type.name !== "numberedListItem") break;
    if (item.attrs.start != null) return Number(item.attrs.start) + offset;
    offset++;
  }
  return offset;
}
function prefix(pos: ResolvedPos) {
  const node = pos.parent;
  switch (node.type.name) {
    case "heading":
      return "#".repeat(node.attrs.level) + " ";
    case "quote":
      return "> ";
    case "bulletListItem":
    case "toggleListItem":
      return "- ";
    case "numberedListItem":
      return ordinal(pos) + ". ";
    case "checkListItem":
      return node.attrs.checked ? "- [x] " : "- [ ] ";
    default:
      return "";
  }
}

function blockSource(node: PMNode) {
  switch (node.type.name) {
    case "image":
      return imageSource(node);
    case "divider":
      return "---";
    case "table":
      return tableSource(node);
  }
}

function decorations(state: EditorState, focused: boolean) {
  const { selection, doc } = state;
  const { $from, to } = selection;
  const result = blockDecorations(state, focused);
  if (!focused) return DecorationSet.create(doc, result);
  if (selection instanceof NodeSelection) {
    const node = selection.node;
    const source = blockSource(
      node.type.name === "blockContainer" ? (node.firstChild ?? node) : node,
    );
    if (source) result.push(marker(to, 1, source, "block"));
    return DecorationSet.create(doc, result);
  }
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "table") {
      if (to <= $from.end(d))
        result.push(marker($from.after(d), 1, tableSource(node), "block"));
      break;
    }
  }
  const parent = $from.parent;
  if (parent.isTextblock && to <= $from.end()) {
    const start = $from.start();
    if (parent.type.name === "codeBlock") {
      const fence = backticks(parent.textContent, 3);
      const language = parent.attrs.language;
      result.push(
        marker(
          start,
          -1,
          fence + (language && language !== "text" ? language : "") + "\n",
          "fence",
        ),
        marker($from.end(), 1, "\n" + fence, "fence"),
      );
    } else {
      const label = prefix($from);
      if (label) {
        result.push(marker(start, -2, label, "prefix"));
        result.push(
          Decoration.node($from.before(), $from.after(), {
            class: "md-active-block",
          }),
        );
      }
      const { tokens, focus } = inlineTokens(parent, {
        from: $from.parentOffset,
        to: to - start,
      });
      for (const [offset, { open, close }] of tokens) {
        if (open) result.push(marker(start + offset, -1, open));
        if (close) result.push(marker(start + offset, 1, close));
      }
      for (const range of focus) {
        result.push(
          Decoration.inline(start + range.from, start + range.to, {
            class: "md-source md-source-" + range.mark.type.name,
          }),
        );
      }
    }
  }
  return result.length ? DecorationSet.create(doc, result) : null;
}

export const markdownPreview = createExtension(() => ({
  key: "markdownPreview",
  prosemirrorPlugins: [
    new Plugin<boolean>({
      // BlockNote already converts "> " to a quote. Accept the compact form too.
      appendTransaction(transactions, _, state) {
        if (!transactions.some((tr) => tr.docChanged)) return;
        const { $from } = state.selection;
        if ($from.parent.type.name !== "paragraph") return;
        const text = $from.parent.textContent;
        if (!text.startsWith(">") || !callout(text.slice(1).trimStart()))
          return;
        return state.tr
          .delete(
            $from.start(),
            $from.start() + /^>[ \t]*/.exec(text)![0].length,
          )
          .setNodeMarkup($from.before(), state.schema.nodes.quote);
      },
      state: {
        init: () => false,
        apply(tr, focused) {
          if (tr.getMeta("blur")) return false;
          return focused || Boolean(tr.getMeta("focus"));
        },
      },
      props: {
        handleKeyDown(view, event) {
          if (
            event.key !== "Enter" ||
            event.isComposing ||
            event.shiftKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
          )
            return false;
          const { selection, tr, schema } = view.state;
          const { $from } = selection;
          if (!selection.empty || $from.parent.type.name !== "quote")
            return false;
          const text = quoteText($from.parent);
          if (
            !callout(text) ||
            text.includes("\n") ||
            $from.parentOffset !== text.length
          )
            return false;
          view.dispatch(
            tr
              .replaceSelectionWith(schema.nodes.hardBreak.create())
              .scrollIntoView(),
          );
          return true;
        },
        handleClickOn(view, _pos, node, nodePos, event, direct) {
          if (
            !direct ||
            !["image", "divider"].includes(node.type.name) ||
            event.button !== 0
          )
            return false;
          view.dispatch(
            view.state.tr.setSelection(
              NodeSelection.create(view.state.doc, nodePos),
            ),
          );
          view.focus();
          return true;
        },
        decorations(state) {
          return decorations(state, !!this.getState(state));
        },
      },
    }),
  ],
}));
