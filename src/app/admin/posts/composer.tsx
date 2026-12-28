"use client";
import { BlockNoteEditor, type PartialBlock } from "@blocknote/core";
import { zh } from "@blocknote/core/locales";
import "@blocknote/core/style.css";
import { useEffect, useRef, useState } from "react";
import { markdownPreview } from "@/modules/editor/markdown-preview";
import { restoreFences, exportFences } from "@/modules/reading/fences";
import { callout, preserveCalloutLines } from "@/modules/editor/callouts";
import WikiMenu from "../knowledge/wiki-menu";
import SlashMenu from "./slash-menu";
import ImageZoom from "../../image-zoom";
import {
  addRowAfter,
  addColumnAfter,
  deleteColumn,
  deleteRow,
  setCellAttr,
  isInTable,
  findTable,
  TableMap,
} from "@tiptap/pm/tables";
import Library, { upload, formats, type Picture } from "../media/library";
import { blocks, type ContentBlock } from "@/modules/editor/blocks";

type Props = {
  notes?: boolean;
  initial: ContentBlock[];
  onChange: (value: unknown) => void;
  onUpload: (busy: boolean) => void;
  onReady: () => void;
  locked: boolean;
};
export default function Composer({
  notes,
  initial,
  onChange,
  onReady,
  onUpload,
  locked,
}: Props) {
  const imageInput = useRef<HTMLInputElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const sourceDialog = useRef<HTMLDialogElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const original = useRef("");
  const [source, setSource] = useState("");
  const [sourceError, setSourceError] = useState("");
  useEffect(() => {
    if (source === original.current) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [source]);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const [library, setLibrary] = useState(false);
  const [outline, setOutline] = useState(false);
  const [editor] = useState(() =>
    BlockNoteEditor.create({
      dictionary: zh,
      extensions: [markdownPreview()],
      initialContent: initial.length ? (initial as PartialBlock[]) : undefined,
      domAttributes: {
        editor: {
          "aria-label": "正文",
          role: "textbox",
          "aria-multiline": "true",
        },
      },
      uploadFile: async (file) => (await upload(file, setProgress)).url,
    }),
  );
  useEffect(() => {
    editor.mount(host.current!);
    const cancel = editor.onChange((e) => onChange(e.document));
    onReady();
    return () => {
      cancel();
      editor.unmount();
    };
  }, [editor, onChange, onReady]);
  useEffect(() => {
    editor.isEditable = !locked;
  }, [editor, locked]);
  function insert(block: PartialBlock) {
    const cursor = editor.getTextCursorPosition().block;
    editor.insertBlocks([block], cursor, "after");
    editor.focus();
  }
  function picture(pic: Pick<Picture, "url" | "altText">) {
    insert({
      type: "image",
      props: { url: pic.url, caption: pic.altText, name: "" },
    });
    setLibrary(false);
  }
  async function files(files: FileList) {
    if (progress !== null || locked) return;
    const all = Array.from(files);
    setProblem("");
    setProgress(0);
    onUpload(true);
    try {
      for (const file of all) {
        const url = await editor.uploadFile!(file);
        if (typeof url === "string") picture({ url, altText: "" });
      }
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setProgress(null);
      onUpload(false);
    }
  }
  async function markdown(file: File) {
    try {
      if (file.size > 1024 * 1024) throw Error("Markdown 文件过大");
      const text = await file.text();
      const parsed = editor.tryParseMarkdownToBlocks(
        preserveCalloutLines(text),
      );
      restoreFences(text, parsed);
      if (!blocks.safeParse(parsed).success)
        throw Error("含不支持的块或外部图片，请先将图片上传到媒体库");
      if (confirm("用导入的 Markdown 替换编辑区正文？可通过撤销还原。")) {
        editor.replaceBlocks(editor.document, parsed);
        setProblem("");
      }
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  function closeSource() {
    setSource(original.current);
    sourceDialog.current?.close();
  }
  function applySource() {
    try {
      if (source !== original.current) {
        if (source.length > 1000000) throw Error("Markdown 过大");
        const parsed = editor.tryParseMarkdownToBlocks(
          preserveCalloutLines(source),
        );
        restoreFences(source, parsed);
        if (!blocks.safeParse(parsed).success)
          throw Error("含不支持的格式或外部图片，原稿已保留");
        editor.replaceBlocks(
          editor.document,
          parsed.length ? parsed : [{ type: "paragraph" }],
        );
      }
      closeSource();
    } catch (e) {
      setSourceError((e as Error).message);
    }
  }
  function markdownSource() {
    return exportFences(editor.blocksToMarkdownLossy(), editor.document);
  }
  function download(text = markdownSource()) {
    const url = URL.createObjectURL(
      new Blob([text], {
        type: "text/markdown;charset=utf-8",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "article.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const commands: [string, () => void][] = [
    ["撤销", () => editor.undo()],
    ["重做", () => editor.redo()],
    ["粗体", () => editor.toggleStyles({ bold: true })],
    ["斜体", () => editor.toggleStyles({ italic: true })],
    ["删除线", () => editor.toggleStyles({ strike: true })],
    ["下划线", () => editor.toggleStyles({ underline: true })],
    ["行内代码", () => editor.toggleStyles({ code: true })],
    [
      "链接",
      () => {
        const url = prompt("输入 HTTPS 或 HTTP 链接");
        if (url && /^https?:\/\//i.test(url))
          editor.createLink(url, editor.getSelectedText() || url);
      },
    ],
    ["分隔线", () => insert({ type: "divider" })],
    [
      "表格",
      () =>
        insert({
          type: "table",
          content: {
            type: "tableContent",
            rows: [{ cells: ["列一", "列二"] }, { cells: ["", ""] }],
          },
        }),
    ],
  ];
  const types = {
    paragraph: "段落",
    heading: "标题",
    bulletListItem: "无序列表",
    numberedListItem: "有序列表",
    checkListItem: "任务",
    quote: "引用",
    codeBlock: "代码",
  };
  return (
    <div
      className="composer"
      onKeyDownCapture={(e) => {
        if (e.key === "F1" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (!document.querySelector("dialog[open]"))
            help.current?.showModal();
        }
      }}
      onPasteCapture={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          e.stopPropagation();
          void files(e.clipboardData.files);
          return;
        }
        const text = e.clipboardData.getData("text/plain");
        if (
          !locked &&
          text.length <= 100000 &&
          /^>/.test(text) &&
          callout(text.slice(1).trimStart())
        ) {
          const { block } = editor.getTextCursorPosition();
          if (
            block.type !== "paragraph" ||
            block.content.length ||
            block.children.length ||
            editor.getSelection()
          )
            return;
          const parsed = editor.tryParseMarkdownToBlocks(
            preserveCalloutLines(text),
          );
          if (parsed[0]?.type !== "quote" || !blocks.safeParse(parsed).success)
            return;
          e.preventDefault();
          e.stopPropagation();
          editor.replaceBlocks([block], parsed);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) e.preventDefault();
      }}
      onDropCapture={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          void files(e.dataTransfer.files);
        }
      }}
    >
      <nav className="tools" aria-label="正文工具">
        <button
          type="button"
          aria-expanded={outline}
          onClick={() => setOutline(!outline)}
        >
          大纲
        </button>
        <select
          aria-label="块类型"
          value=""
          onChange={(e) => {
            const block = editor.getTextCursorPosition().block;
            if (!["image", "divider", "table"].includes(block.type)) {
              editor.updateBlock(block, {
                type: e.target.value as keyof typeof types,
              } as PartialBlock);
              editor.focus();
            }
          }}
        >
          <option value="" disabled>
            块类型
          </option>
          {Object.entries(types).map(([type, label]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </select>
        {commands.map(([label, act]) => (
          <button
            key={label}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              act();
              editor.focus();
            }}
          >
            {label}
          </button>
        ))}
        <label>
          上传图片
          <input
            type="file"
            ref={imageInput}
            multiple
            accept={formats}
            disabled={progress !== null}
            onChange={(e) => {
              if (e.target.files?.length) void files(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={() => setLibrary(!library)}>
          媒体库
        </button>
        <label>
          导入 Markdown
          <input
            type="file"
            accept=".md,.markdown"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void markdown(file);
              e.target.value = "";
            }}
          />
        </label>
        <button
          type="button"
          onClick={() => {
            original.current = markdownSource();
            setSource(original.current);
            setSourceError("");
            sourceDialog.current?.showModal();
          }}
        >
          Markdown 源码
        </button>
        <button type="button" onClick={() => download()}>
          导出 Markdown
        </button>
        <button
          type="button"
          aria-keyshortcuts="F1"
          onClick={() => help.current?.showModal()}
        >
          快捷键
        </button>
      </nav>
      <dialog ref={help} aria-label="快捷键帮助" className="shortcut-help">
        <h2>写作快捷键</h2>
        <p>在 Mac 上用 ⌘ 替代 Ctrl，用 Option 替代 Alt。</p>
        <dl>
          {[
            ["/", "打开插入菜单"],
            ["↑ ↓ / Enter", "选择并插入"],
            ["Ctrl + B", "粗体"],
            ["Ctrl + I", "斜体"],
            ["Ctrl + Alt + 1 – 3", "一级至三级标题"],
            ["Ctrl + Alt + Q", "引用"],
            ["Shift + Enter", "块内换行"],
            ["Ctrl + Z", "撤销"],
            ["Ctrl + Shift + Z", "重做"],
            ["Esc", "关闭弹窗、菜单或退出专注"],
            ["F1", "在正文中打开帮助"],
          ].map(([key, name]) => (
            <div key={key}>
              <dt>
                <kbd>{key}</kbd>
              </dt>
              <dd>{name}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={() => help.current?.close()}>
          关闭帮助
        </button>
      </dialog>
      <dialog
        ref={sourceDialog}
        className="source-dialog"
        aria-label="Markdown 源码"
        onCancel={(e) => {
          e.preventDefault();
          if (source === original.current || confirm("丢弃源码修改？"))
            closeSource();
        }}
      >
        <strong>Markdown 源码</strong>
        <p>
          源码修改不会自动保存。应用后将重新解析全文，颜色、折叠列表、图片尺寸和合并单元格等格式可能丢失，可撤销。
        </p>
        <textarea
          spellCheck={false}
          aria-label="编辑 Markdown 源码"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
        {sourceError && <p role="alert">{sourceError}</p>}
        <nav>
          <button type="button" onClick={applySource}>
            应用并返回实时预览
          </button>
          <button type="button" onClick={() => download(source)}>
            下载源码
          </button>
          <button
            type="button"
            onClick={() => sourceDialog.current?.requestClose()}
          >
            取消
          </button>
        </nav>
      </dialog>
      {library && <Library choose={picture} />}
      {outline && <Outline editor={editor} />}
      {progress !== null && (
        <small>
          上传中 {progress}% <progress value={progress} max={100} />
        </small>
      )}
      {problem && <p role="alert">{problem}</p>}
      {notes && <WikiMenu editor={editor} />}
      <SlashMenu
        editor={editor}
        upload={() => imageInput.current?.click()}
        library={() => setLibrary(true)}
      />
      <div className="bn-container" ref={host} />
      <ImageTools editor={editor} />
      <TableTools editor={editor} />
      <Statistics editor={editor} />
    </div>
  );
}

function Statistics({ editor }: { editor: BlockNoteEditor }) {
  const [words, setWords] = useState(0);
  useEffect(() => {
    const update = () => {
      const { doc } = editor.prosemirrorState;
      const text = doc
        .textBetween(0, doc.content.size, "\n", "\n")
        .replace(/^\[![a-z]+\][+-]?/gim, "");
      setWords(
        text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu)
          ?.length ?? 0,
      );
    };
    const timer = setTimeout(update, 0);
    const cancel = editor.onChange(update);
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [editor]);
  return (
    <small style={{ padding: "8px 16px", textAlign: "right" }}>
      共 {words} 字 · 预计阅读 {Math.ceil(words / 300)} 分钟
    </small>
  );
}

function TableTools({ editor }: { editor: BlockNoteEditor }) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  useEffect(() => {
    const update = () => {
      const state = editor.prosemirrorState;
      const table = isInTable(state) && findTable(state.selection.$from);
      setSize(table ? TableMap.get(table.node) : undefined);
    };
    const a = editor.onSelectionChange(update),
      b = editor.onChange(update);
    return () => {
      a();
      b();
    };
  }, [editor]);
  if (!size) return null;
  const actions: [string, typeof addRowAfter, boolean?][] = [
    ["下方插入行", addRowAfter, size.height >= 500],
    ["右侧插入列", addColumnAfter, size.width >= 64],
    ["删除行", deleteRow, size.height <= 1],
    ["删除列", deleteColumn, size.width <= 1],
    ["左对齐", setCellAttr("textAlignment", "left")],
    ["居中对齐", setCellAttr("textAlignment", "center")],
    ["右对齐", setCellAttr("textAlignment", "right")],
  ];
  return (
    <nav aria-label="表格工具" className="tools">
      {actions.map(([label, cmd, disabled]) => (
        <button
          type="button"
          key={label}
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const view = editor.prosemirrorView;
            cmd(view.state, view.dispatch);
            view.focus();
          }}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
function ImageTools({ editor }: { editor: BlockNoteEditor }) {
  const [picture, setPicture] = useState<{
    id: string;
    url: string;
    caption: string;
    width: number;
  }>();
  useEffect(() => {
    const update = () => {
      const { $from } = editor.prosemirrorState.selection;
      const id = $from.parent.attrs.id;
      const block = id ? editor.getBlock(id) : undefined;
      setPicture(
        block?.type === "image"
          ? {
              id,
              url: block.props.url,
              caption: block.props.caption,
              width: block.props.previewWidth ?? 512,
            }
          : undefined,
      );
    };
    const a = editor.onSelectionChange(update),
      b = editor.onChange(update);
    return () => {
      a();
      b();
    };
  }, [editor]);
  if (!picture) return null;
  return (
    <nav className="tools" aria-label="图片工具">
      <ImageZoom url={picture.url} caption={picture.caption} />
      <input
        aria-label="图片宽度"
        type="range"
        min={48}
        max={1200}
        value={picture.width}
        onChange={(e) =>
          editor.updateBlock(picture.id, {
            type: "image",
            props: { previewWidth: e.target.valueAsNumber },
          })
        }
      />
      <span>{picture.width} px</span>
    </nav>
  );
}
function Outline({ editor }: { editor: BlockNoteEditor }) {
  const [rows, setRows] = useState(() => editor.document);
  useEffect(() => editor.onChange((e) => setRows(e.document)), [editor]);
  function headings(blocks: typeof rows): typeof rows {
    return blocks.flatMap((b) => [
      ...(b.type === "heading" ? [b] : []),
      ...headings(b.children),
    ]);
  }
  const entries = headings(rows);
  return (
    <nav aria-label="文章大纲" className="outline">
      {!entries.length && <small>插入标题后会在这里显示目录</small>}
      {entries.map(
        (b) =>
          b.type === "heading" && (
            <button
              key={b.id}
              type="button"
              style={{ paddingLeft: b.props.level * 14 }}
              onClick={() => {
                editor.setTextCursorPosition(b.id, "start");
                editor.focus();
                editor.domElement
                  ?.querySelector('[data-id="' + CSS.escape(b.id) + '"]')
                  ?.scrollIntoView({ block: "center" });
              }}
            >
              {b.content
                .map((t) =>
                  t.type === "text"
                    ? t.text
                    : t.content.map((s) => s.text).join(""),
                )
                .join("") || "未命名标题"}
            </button>
          ),
      )}
    </nav>
  );
}
