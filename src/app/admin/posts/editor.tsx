"use client";
import { pageTemplates } from "@/themes/default/manifest";
import dynamic from "next/dynamic";
import { useState, useRef, useEffect, useCallback } from "react";
import { z } from "zod";
import { blocks } from "@/modules/editor/blocks";
import { draft } from "@/modules/content/model";
import EditorLinks from "../knowledge/editor-links";
import History from "./history";
const Composer = dynamic(() => import("./composer"), {
  ssr: false,
  loading: () => <p>加载编辑器…</p>,
});
import type { adminPost } from "@/modules/content/service";
import {
  typeLabels,
  visibilityLabels,
  statusLabels,
  contentPath,
  type Kind,
} from "@/modules/content/model";
import { send } from "./send";
import { wallTime, resolveTime } from "@/modules/operations/time";
type Term = { id: string; name: string };
type Props = {
  timezone: string;
  page?: boolean;
  note?: string;
  post?: ReturnType<typeof adminPost>;
  categories: Term[];
  tags: Term[];
};
function Options({
  kind,
  items,
  selected,
  onAdded,
}: {
  kind: Kind;
  items: Term[];
  selected: string[];
  onAdded: () => void;
}) {
  const [terms, setTerms] = useState(items);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState("");
  const [checked, setChecked] = useState(selected);
  const label = kind === "categories" ? "分类" : "标签";
  async function add() {
    try {
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}_-]+/gu, "-");
      const created: Term = await send(kind, "POST", { name, slug });
      setTerms([...terms, created]);
      setChecked((previous) => [...previous, created.id]);
      onAdded();
      setName("");
      setProblem("");
    } catch (e) {
      setProblem((e as Error).message);
    }
  }
  return (
    <div>
      <strong>{label}</strong>
      <div className="terms">
        {terms.map((t) => (
          <label key={t.id}>
            <input
              type="checkbox"
              name={kind}
              value={t.id}
              checked={checked.includes(t.id)}
              onChange={(e) =>
                setChecked(
                  e.target.checked
                    ? [...checked, t.id]
                    : checked.filter((v) => v !== t.id),
                )
              }
            />
            {t.name}
          </label>
        ))}
      </div>
      <nav>
        <input
          aria-label={"新建" + label}
          placeholder={"新建" + label}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="button" disabled={!name.trim()} onClick={add}>
          添加{label}
        </button>
      </nav>
      {problem && <small role="alert">{problem}</small>}
    </div>
  );
}
const recovery = z.strictObject({
  version: z.int(),
  data: draft.extend({ title: z.string().max(200) }),
});
type Recovery = z.infer<typeof recovery>;
function cacheKey(id?: string) {
  return "cms-draft:" + (id ?? "new");
}
export default function Editor(props: Props) {
  const [copy, setCopy] = useState<Recovery>();
  const [pending, setPending] = useState(true);
  const key = cacheKey(
    props.post?.id ??
      (props.page
        ? "page:new"
        : props.note !== undefined
          ? "note:" + props.note
          : undefined),
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const result = recovery.safeParse(
          JSON.parse(sessionStorage.getItem(key) ?? "null"),
        );
        if (result.success) setCopy(result.data);
        else setPending(false);
      } catch {
        setPending(false);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [key]);
  if (pending && copy)
    return (
      <section>
        <h1>发现本地草稿</h1>
        <p>{copy.data.title || "未命名"}</p>
        {copy.version !== (props.post?.version ?? 0) && (
          <p>服务器版本已变化。恢复后可先导出 Markdown，不会自动覆盖服务器。</p>
        )}
        <nav>
          <button onClick={() => setPending(false)}>恢复本地草稿</button>
          <button
            onClick={() => {
              sessionStorage.removeItem(key);
              setCopy(undefined);
              setPending(false);
            }}
          >
            丢弃本地草稿
          </button>
        </nav>
      </section>
    );
  return pending ? <p>读取草稿…</p> : <Workspace {...props} copy={copy} />;
}
function Workspace({
  timezone,
  page,
  post: original,
  note,
  categories,
  tags,
  copy,
}: Props & { copy?: Recovery }) {
  const draftKey =
    original?.id ??
    (page ? "page:new" : note !== undefined ? "note:" + note : undefined);
  const [post, setPost] = useState(original);
  const [planned, plan] = useState(() =>
    original?.scheduledAt ? wallTime(original.scheduledAt, timezone) : "",
  );
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) return;
    function escape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !document.querySelector("dialog[open],.slash-menu")
      )
        setFocus(false);
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [focus]);
  const initial = copy?.data ?? original;
  const type =
    original?.type ?? (page ? "page" : note !== undefined ? "note" : "post");
  const [busy, setBusy] = useState(false),
    [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false),
    [uploading, setUploading] = useState(false);
  const [dirty, setDirty] = useState(!!copy);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [conflict, setConflict] = useState(
    !!copy && copy.version !== (original?.version ?? 0),
  );
  const [storageProblem, setStorageProblem] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const value = useRef<unknown>(initial?.contentJson ?? []);
  const count = useRef(0);
  const writing = useRef(false);
  const mark = useCallback(() => {
    setError("");
    setDirty(true);
    setGeneration(++count.current);
  }, []);
  const changed = useCallback(
    (data: unknown) => {
      value.current = data;
      mark();
    },
    [mark],
  );
  const mounted = useCallback(() => setReady(true), []);
  const url = "posts/" + post?.id;
  const payload = useCallback(() => {
    const data = new FormData(form.current!);
    return {
      title: String(data.get("title") ?? ""),
      slug: data.get("slug"),
      excerpt: data.get("excerpt"),
      visibility: type === "note" ? "private" : data.get("visibility"),
      contentJson: value.current,
      contentSchemaVersion: 2,
      ...(type === "page"
        ? {
            pageNav: data.has("pageNav"),
            pageTemplate: data.get("pageTemplate"),
          }
        : {
            categoryIds: data.getAll("categories"),
            tagIds: data.getAll("tags"),
          }),
      seoTitle: data.get("seoTitle") ?? "",
      seoDescription: data.get("seoDescription") ?? "",
    };
  }, [type]);
  const save = useCallback(async () => {
    if (writing.current || !ready || conflict || uploading || !form.current)
      return;
    const data = payload();
    if (!navigator.onLine) {
      setOffline(true);
      return;
    }
    if (!data.title.trim()) {
      setError("请输入标题");
      return;
    }
    if (!blocks.safeParse(data.contentJson).success) {
      setError("正文包含不支持的格式或图片，请检查后重试");
      return;
    }
    writing.current = true;
    const at = count.current;
    setSaving(true);
    setError("");
    try {
      const saved: NonNullable<Props["post"]> = await send(
        post ? url : "posts",
        post ? "PATCH" : "POST",
        { ...data, ...(post ? { version: post.version } : { type }) },
      );
      setPost(saved);
      if (!post)
        window.history.replaceState(null, "", "/admin/posts/" + saved.id);
      if (at === count.current) setDirty(false);
      try {
        sessionStorage.removeItem(cacheKey(post?.id ?? draftKey));
      } catch {
        setStorageProblem(true);
      }
    } catch (e) {
      if ((e as { status?: number }).status === 409) setConflict(true);
      setError((e as Error).message);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }, [ready, conflict, uploading, payload, post, url, type, draftKey]);
  useEffect(() => {
    const update = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) setError("");
    };
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    update();
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  useEffect(() => {
    if (!ready || !dirty || !form.current || busy) return;
    const data = payload();
    try {
      sessionStorage.setItem(
        cacheKey(post?.id ?? draftKey),
        JSON.stringify({
          version: conflict
            ? (copy?.version ?? original?.version ?? 0)
            : (post?.version ?? 0),
          data: { ...data, type },
        }),
      );
    } catch {
      setTimeout(() => setStorageProblem(true), 0);
    }
    if (
      conflict ||
      error ||
      saving ||
      uploading ||
      offline ||
      !data.title.trim() ||
      (post && post.status !== "draft")
    )
      return;
    const timeout = setTimeout(() => void save(), 1800);
    return () => clearTimeout(timeout);
  }, [
    ready,
    dirty,
    generation,
    draftKey,
    copy,
    original,
    conflict,
    busy,
    payload,
    post,
    type,
    saving,
    uploading,
    offline,
    save,
    error,
  ]);
  async function act(action: string) {
    if (writing.current || dirty || !post || uploading) return;
    if (action === "delete" && !confirm("移入回收站？")) return;
    setBusy(true);
    setError("");
    try {
      const remove = action === "delete";
      const scheduledAt =
        action === "schedule" ? resolveTime(planned, timezone) : undefined;
      if (scheduledAt !== undefined && scheduledAt <= Date.now())
        throw Error("请选择未来的时间");
      await send(
        remove ? url : url + "/" + action,
        remove ? "DELETE" : "POST",
        { version: post.version, scheduledAt },
      );
      if (remove)
        window.location.assign(
          new URL(
            type === "note"
              ? "/admin/knowledge"
              : type === "page"
                ? "/admin/pages"
                : "/admin/posts",
            window.location.origin,
          ),
        );
      else location.reload();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const blocked = busy || saving || uploading || !ready || conflict || offline;
  return (
    <section className={focus ? "writing-focus" : undefined}>
      <button
        className="focus-toggle"
        type="button"
        aria-pressed={focus}
        onClick={() => setFocus(!focus)}
      >
        {focus ? "退出专注 · Esc" : "专注写作"}
      </button>
      {post && (
        <nav>
          <strong>
            {statusLabels[post.status]} · #{post.publicId}
          </strong>
          <a
            href={"/admin/" + url + "/preview"}
            target="_blank"
            rel="noreferrer"
          >
            预览已保存内容
          </a>
          {post.status === "published" && post.visibility !== "private" && (
            <a href={contentPath(post)} target="_blank" rel="noreferrer">
              查看原文
            </a>
          )}
        </nav>
      )}
      <form
        className="editor"
        ref={form}
        method="post"
        onChange={(e) => {
          if (e.target.getAttribute("name")) mark();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={busy}>
          <div className="pair">
            <label>
              内容类型
              <select name="kind" disabled value={type}>
                <option value={type}>{typeLabels[type]}</option>
              </select>
            </label>
            <label>
              可见性
              <select
                name="visibility"
                key={type}
                disabled={type === "note"}
                defaultValue={initial?.visibility ?? "private"}
              >
                {Object.entries(visibilityLabels).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            标题
            <input
              name="title"
              maxLength={200}
              required
              defaultValue={initial?.title ?? note}
            />
          </label>
          <h2 className="caption">正文</h2>
          <small>
            {type === "note"
              ? "仅登录可见，不能发布。输入 [[ 搜索笔记，用方向键选择，按 Enter 插入。"
              : "用 [[标题]]、[[别名|显示文字]] 或 [[#编号]] 关联内容。公开正文中的文字对访客可见。"}
          </small>
          <Composer
            notes={type === "note"}
            initial={initial?.contentJson ?? []}
            onChange={changed}
            onReady={mounted}
            onUpload={setUploading}
            locked={busy}
          />
          <label>
            摘要
            <textarea
              name="excerpt"
              maxLength={500}
              rows={2}
              defaultValue={initial?.excerpt}
            />
          </label>
          <label>
            {type === "page" ? "页面别名" : "别名（不影响网址）"}
            <input name="slug" maxLength={120} defaultValue={initial?.slug} />
          </label>
          <small>
            可用字母、数字、汉字、短横线和下划线。
            {type === "page" &&
              "填写 about 即可通过 /about 访问。留空用数字地址，修改别名后旧别名失效。"}
          </small>
          {type === "page" && (
            <label>
              页面模板
              <select
                name="pageTemplate"
                defaultValue={initial?.pageTemplate ?? "default"}
              >
                {Object.entries(pageTemplates).map(([key, title]) => (
                  <option key={key} value={key}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {type === "page" && (
            <label>
              <input
                style={{ width: "auto" }}
                type="checkbox"
                name="pageNav"
                defaultChecked={initial?.pageNav}
              />{" "}
              加入顶部导航
              <small>
                公开发布后自动显示，撤回或转为私密时自动移除。导航名称使用标题前
                16 个字符。
              </small>
            </label>
          )}
          {type !== "page" && (
            <div className="pair">
              <Options
                kind="categories"
                items={categories}
                onAdded={mark}
                selected={initial?.categoryIds ?? []}
              />
              <Options
                kind="tags"
                items={tags}
                onAdded={mark}
                selected={initial?.tagIds ?? []}
              />
            </div>
          )}
          {type !== "note" && (
            <details>
              <summary>搜索引擎信息</summary>
              <label>
                SEO 标题
                <input
                  name="seoTitle"
                  maxLength={200}
                  defaultValue={initial?.seoTitle}
                />
              </label>
              <label>
                SEO 描述
                <input
                  name="seoDescription"
                  maxLength={500}
                  defaultValue={initial?.seoDescription}
                />
              </label>
            </details>
          )}
          {post?.status === "published" && <p>保存后立即更新已发布内容。</p>}
          {post &&
            type !== "note" &&
            ["draft", "scheduled"].includes(post.status) && (
              <details open={post.status === "scheduled"}>
                <summary>
                  定时发布
                  {post.scheduledAt
                    ? " · " +
                      wallTime(post.scheduledAt, timezone).replace("T", " ") +
                      " " +
                      timezone
                    : ""}
                </summary>
                <label>
                  发布时间（{timezone}）
                  <input
                    type="datetime-local"
                    value={planned}
                    onChange={(e) => plan(e.target.value)}
                  />
                </label>
                <small>
                  按站点时区执行，沿用已保存的可见性。
                  {dirty ? "请先保存内容，再设置发布计划。" : ""}
                </small>
                <nav>
                  <button
                    type="button"
                    disabled={blocked || dirty || !planned}
                    onClick={() => act("schedule")}
                  >
                    {post.status === "scheduled" ? "更新计划" : "确认定时发布"}
                  </button>
                  {post.status === "scheduled" && (
                    <button
                      type="button"
                      disabled={blocked || dirty}
                      onClick={() => act("unpublish")}
                    >
                      取消定时
                    </button>
                  )}
                </nav>
              </details>
            )}
          <small role="status" className="save-state">
            {conflict
              ? "版本冲突，请先导出正文并刷新，未覆盖服务器"
              : uploading
                ? "正在上传图片"
                : offline
                  ? "离线，等待重新连接"
                  : saving
                    ? "正在保存…"
                    : dirty
                      ? post && post.status !== "draft"
                        ? "修改尚未提交，请手动保存"
                        : "待保存"
                      : post
                        ? "已保存 · v" + post.version
                        : "输入标题后自动保存草稿"}
          </small>
          {storageProblem && <small>浏览器暂存不可用，请及时手动保存。</small>}
          {error && <p role="alert">{error}</p>}
          <nav>
            <button type="submit" disabled={blocked}>
              {!post ? "保存草稿" : "保存修改"}
            </button>
            {post && (
              <>
                {type !== "note" && (
                  <button
                    type="button"
                    disabled={blocked || dirty}
                    onClick={() =>
                      act(post.status === "published" ? "unpublish" : "publish")
                    }
                  >
                    {post.status === "published"
                      ? "撤回草稿"
                      : post.visibility === "private"
                        ? "发布（仅自己可见）"
                        : "发布"}
                  </button>
                )}
                <button
                  type="button"
                  className="danger end"
                  disabled={blocked || dirty}
                  onClick={() => act("delete")}
                >
                  移入回收站
                </button>
              </>
            )}
          </nav>
        </fieldset>
      </form>
      {post && !focus && (
        <EditorLinks key={post.id + post.version} id={post.id} />
      )}
      {post && (
        <History
          key={post.version}
          id={post.id}
          version={post.version}
          disabled={dirty || blocked}
        />
      )}
    </section>
  );
}
