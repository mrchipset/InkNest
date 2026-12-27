"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { send } from "../posts/send";
import { preserveCalloutLines } from "@/modules/editor/callouts";
import {
  eligible,
  vaultPath,
  prepareMarkdown,
  vaultResolver,
  mapWiki,
  type Imported,
} from "@/modules/knowledge/vault";
import { blocks } from "@/modules/editor/blocks";
import type { tree } from "@/modules/knowledge/folders";

type Tree = ReturnType<typeof tree>;
async function get(path: string) {
  const r = await fetch("/api/v1/" + path);
  if (!r.ok) throw Error("读取失败，请检查登录状态");
  return (await r.json()).data;
}
function safe(value: string) {
  return (
    value.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/[. ]+$/, "") || "_"
  );
}
export default function Transfer() {
  const router = useRouter();
  const [pending, review] = useState<File[]>([]);
  const [busy, set] = useState(false),
    [status, say] = useState(""),
    [errors, report] = useState<string[]>([]);
  async function run(task: () => Promise<void>) {
    review([]);
    set(true);
    report([]);
    say("准备中…");
    try {
      await task();
    } catch (e) {
      say((e as Error).message);
    } finally {
      set(false);
    }
  }
  async function load(files: File[]) {
    const { BlockNoteEditor } = await import("@blocknote/core");
    const editor = BlockNoteEditor.create();
    const failures: string[] = [];
    const imported: Imported[] = [];
    let done = 0;
    for (const file of files) {
      say("正在导入 " + file.name);
      try {
        if (file.size > 1024 * 1024) throw Error("文件超过 1 MiB");
        const title = file.name.replace(/\.md$/i, "");
        const path = vaultPath(file).slice(0, -1);
        const source = prepareMarkdown(await file.text());
        const contentJson = editor.tryParseMarkdownToBlocks(
          preserveCalloutLines(source),
        );
        if (!blocks.safeParse(contentJson).success)
          throw Error("含不支持的格式或图片");
        const created = await send("knowledge/import", "POST", {
          title,
          path,
          contentJson,
        });
        imported.push({
          ...created,
          title,
          path: [...path, title].join("/"),
          contentJson: blocks.parse(contentJson),
        });
        done++;
      } catch (e) {
        failures.push(file.name + " · " + (e as Error).message);
      }
    }
    const resolve = vaultResolver(imported);
    const skipped = failures.length;
    for (const f of imported) {
      const contentJson = resolve(f);
      if (!contentJson) continue;
      try {
        await send("posts/" + f.id, "PATCH", {
          contentJson,
          contentSchemaVersion: 2,
          version: 1,
        });
      } catch (e) {
        failures.push(
          f.path + " · 已导入，链接转换失败，请检查 · " + (e as Error).message,
        );
      }
    }
    report(failures);
    say("已导入 " + done + " 篇，跳过 " + skipped + " 篇");
    router.refresh();
  }
  async function download() {
    const data: Tree = await get("knowledge/tree");
    if (!data.notes.length) throw Error("还没有可导出的笔记");
    const { BlockNoteEditor } = await import("@blocknote/core");
    const { zipSync, strToU8 } = await import("fflate");
    const editor = BlockNoteEditor.create();
    const files: Record<string, Uint8Array> = Object.create(null);
    const names = new Set<string>();
    const paths = new Map<string, string>();
    const dirs = new Map(data.folders.map((f) => [f.id, f]));
    for (const n of data.notes) {
      const parts = [safe(n.title)];
      let p = n.parentId;
      while (p) {
        const f = dirs.get(p)!;
        parts.unshift(safe(f.name));
        p = f.parentId;
      }
      const base = parts.join("/");
      let name = base;
      while (names.has(name.toLowerCase())) name += " - " + n.publicId;
      names.add(name.toLowerCase());
      paths.set("#" + n.publicId, name);
    }
    for (const n of data.notes) {
      say("正在导出 " + n.title);
      const post = await get("posts/" + n.id);
      if (post.unsupported || post.type !== "note")
        throw Error("无法导出 " + n.title);
      const token = "wiki" + crypto.randomUUID().replaceAll("-", "");
      const refs: string[] = [];
      const prepared = mapWiki(post.contentJson, (target, label, original) => {
        const path = paths.get(target);
        refs.push(
          path ? "[[" + path + (label ? "|" + label : "") + "]]" : original,
        );
        return token + (refs.length - 1) + "end";
      });
      const md = editor
        .blocksToMarkdownLossy(
          prepared as Parameters<typeof editor.blocksToMarkdownLossy>[0],
        )
        .replace(
          new RegExp(token + "(\\d+)end", "g"),
          (_, i) => refs[Number(i)],
        );
      files[paths.get("#" + n.publicId) + ".md"] = strToU8(md);
    }
    const url = URL.createObjectURL(
      new Blob([new Uint8Array(zipSync(files))], { type: "application/zip" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "InkNest-notes.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    say("已导出 " + data.notes.length + " 篇私密笔记");
  }
  return (
    <fieldset className="kb-manage" disabled={busy}>
      <h2>Markdown 导入与导出</h2>
      <p>
        导入为私密笔记，同目录下同名文件会跳过。导出包包含私密正文，请妥善保管。媒体文件和历史版本不在包内。
      </p>
      <label>
        批量选择 Markdown 文件
        <input
          type="file"
          multiple
          accept=".md"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []).filter((f) =>
              /\.md$/i.test(f.name),
            );
            e.target.value = "";
            if (files.length) void run(() => load(files));
          }}
        />
      </label>
      <label>
        导入 Obsidian Vault 目录
        <input
          type="file"
          multiple
          {...{ webkitdirectory: "" }}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []).filter(eligible);
            e.target.value = "";
            review(files);
            report([]);
            say("");
            if (!files.length) {
              say("目录中没有可导入的 Markdown 文件");
              return;
            }
          }}
        />
      </label>
      {pending.length > 0 && (
        <div className="kb-query">
          <p>
            将导入 {pending.length} 篇私密笔记。已排除隐藏目录、附件和插件配置。
          </p>
          <button onClick={() => void run(() => load(pending))}>
            确认导入目录
          </button>
          <button onClick={() => review([])}>取消导入</button>
        </div>
      )}
      <small>保留子目录。YAML 属性以代码块保留，章节链接定位到笔记。</small>
      <button onClick={() => void run(download)}>导出全部笔记 ZIP</button>
      <p role="status">{status}</p>
      {errors.length > 0 && (
        <ul>
          {errors.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
