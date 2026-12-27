import { createExtension } from "@blocknote/core";
import type { ResolvedPos, Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Plugin, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { backticks, imageSource, inlineTokens, tableSource } from "./markdown";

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

function decorations({ selection, doc }: EditorState) {
  const { $from, to } = selection;
  const result: Decoration[] = [];
  if (selection instanceof NodeSelection) {
    const node = selection.node;
    const source = blockSource(
      node.type.name === "blockContainer" ? (node.firstChild ?? node) : node,
    );
    return source
      ? DecorationSet.create(doc, [marker(to, 1, source, "block")])
      : null;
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
      state: {
        init: () => false,
        apply(tr, focused) {
          if (tr.getMeta("blur")) return false;
          return focused || Boolean(tr.getMeta("focus"));
        },
      },
      props: {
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
          return this.getState(state) ? decorations(state) : null;
        },
      },
    }),
  ],
}));
