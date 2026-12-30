import Hover from "./hover";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { guard } from "../access";
import {
  auditNotes,
  lookup,
  connections,
  graph,
  unresolved,
} from "@/modules/knowledge/service";
import { listCollections, collection } from "@/modules/knowledge/collections";
import { typeLabels, visibilityLabels } from "@/modules/content/model";
import { Failure } from "@/core/http";
import { ConnectionsPanel, CreateTarget } from "./links";
import Folders from "./folders";
import { tree } from "@/modules/knowledge/folders";
import Transfer from "./transfer";
import Atlas from "./atlas";
import { globalGraph } from "@/modules/knowledge/service";
import Graph from "./graph";
import { CollectionEditor, Reindex } from "./manage";
import "./knowledge.css";
export const metadata = { title: "知识库 · InkNest" };
const query = z.object({
  q: z.string().max(100).catch(""),
  type: z.enum(["", "post", "note", "page"]).catch("note"),
  page: z.coerce.number().int().min(1).max(100000).catch(1),
  depth: z.coerce.number().int().min(1).max(3).catch(1),
  rootId: z.uuid().optional(),
  view: z
    .enum([
      "all",
      "missing",
      "collections",
      "atlas",
      "tree",
      "audit",
      "transfer",
    ])
    .catch("all"),
  collection: z.uuid().optional(),
});
export default async function Knowledge({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>;
}) {
  await guard();
  const parsed = query.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const { q, type, page, depth, rootId, view, collection: cid } = parsed.data;
  const active = rootId ? "graph" : view;
  const tabs = [
    ["all", "笔记搜索", "/admin/knowledge"],
    ["transfer", "导入导出", "?view=transfer"],
    ["tree", "笔记目录", "?view=tree"],
    ["atlas", "全局图谱", "?view=atlas"],
    ["audit", "笔记检查", "?view=audit"],
    ["missing", "未解析链接", "?view=missing"],
    ["collections", "集合", "?view=collections"],
  ];
  const pages = (n: number) =>
    "?" + new URLSearchParams({ q, type, page: String(n) });
  function selected() {
    try {
      return rootId ? connections(rootId) : null;
    } catch (e) {
      if (e instanceof Failure && e.status === 404) notFound();
      throw e;
    }
  }
  const current = selected();
  const results = active === "all" ? lookup({ q, type, page }) : null;
  const report = active === "audit" ? auditNotes() : null;
  const pending = report?.broken ?? (active === "missing" ? unresolved() : []);
  const sets = active === "collections" ? listCollections() : [];
  if (cid && !sets.some((c) => c.id === cid)) notFound();
  return (
    <main id="main-content" tabIndex={-1} className="desk kb">
      <Hover />
      <header>
        <h1>知识库</h1>
        <small>仅登录可见 · 笔记不可发布</small>
        <Link className="action end" href="/admin/posts/new?note=">
          ＋ 新建私密笔记
        </Link>
      </header>
      <nav className="kb-tabs">
        {tabs.map(([key, label, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={active === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
        {current && <strong>关系图</strong>}
      </nav>
      <section>
        {results && (
          <>
            <form className="kb-query" action="/admin/knowledge">
              <input
                name="q"
                type="search"
                aria-label="知识库关键词"
                placeholder="搜索标题、摘要和正文"
                maxLength={100}
                defaultValue={q}
              />
              <select name="type" aria-label="筛选内容类型" defaultValue={type}>
                <option value="">所有类型</option>
                <option value="note">笔记</option>
                <option value="post">文章</option>
                <option value="page">页面</option>
              </select>
              <button>搜索</button>
            </form>
            <p>
              共 {results.total} 条 ·{" "}
              {type === "note"
                ? "私密笔记"
                : "后台检索，文章和页面仍按各自可见性展示"}
            </p>
            {results.rows.map((p) => (
              <div className="kb-row" key={p.id}>
                <div>
                  <Link href={"/admin/posts/" + p.id}>{p.title}</Link>
                  <small>
                    {typeLabels[p.type]} · {visibilityLabels[p.visibility]} · #
                    {p.publicId} ·{" "}
                    {new Date(p.updatedAt).toISOString().slice(0, 10)}
                  </small>
                </div>
                <Link href={"?rootId=" + p.id}>关系图 →</Link>
              </div>
            ))}
            {!results.rows.length && (
              <p>没有匹配的内容。可以换个关键词，或新建一篇私密笔记。</p>
            )}
            <nav>
              {page > 1 && <Link href={pages(page - 1)}>上一页</Link>}
              {page * 20 < results.total && (
                <Link href={pages(page + 1)}>下一页</Link>
              )}
            </nav>
            <Reindex />
          </>
        )}
        {active === "transfer" && <Transfer />}
        {active === "tree" && <Folders data={tree()} />}
        {active === "atlas" && <Atlas data={globalGraph()} />}
        {current && (
          <>
            <h2>{current.post.title}</h2>
            <Link href={"/admin/posts/" + current.post.id}>
              编辑内容 · #{current.post.publicId}
            </Link>
            <Graph data={graph(current.post.id, depth)} depth={depth} />
            <ConnectionsPanel data={current} />
          </>
        )}
        {report && (
          <>
            <h2>孤立笔记 · {report.isolated.length}</h2>
            <p>没有与其他私密笔记建立有效双向链接的笔记，自引用不计入。</p>
            {report.isolated.map((n) => (
              <div className="kb-row" key={n.id}>
                <Link href={"/admin/posts/" + n.id}>
                  {n.title} · #{n.publicId}
                </Link>
              </div>
            ))}
          </>
        )}
        {(active === "missing" || report) && (
          <>
            <h2>未解析链接 · {pending.length}</h2>
            {report ? (
              <p>检查所有私密笔记中的缺失目标和重名引用。</p>
            ) : (
              <p>显示最近更新的 100 条。创建目标笔记后，链接会自动关联。</p>
            )}
            {pending.map((p) => (
              <div className="kb-row" key={p.id + p.label}>
                <div>
                  <strong>[[{p.label}]]</strong>
                  <small>
                    来自 <Link href={"/admin/posts/" + p.id}>{p.title}</Link>
                  </small>
                </div>
                <CreateTarget {...p} />
              </div>
            ))}
            {!pending.length && <p>所有链接都已解析。</p>}
          </>
        )}
        {active === "collections" && (
          <>
            <nav>
              <Link href="?view=collections">＋ 新建集合</Link>
              {sets.map((c) => (
                <Link
                  key={c.id}
                  href={"?view=collections&collection=" + c.id}
                  aria-current={c.id === cid ? "page" : undefined}
                >
                  {c.title} · 私密
                </Link>
              ))}
            </nav>
            <CollectionEditor
              key={cid ?? "new"}
              initial={cid ? collection(cid) : undefined}
            />
          </>
        )}
      </section>
    </main>
  );
}
