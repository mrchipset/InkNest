import Link from "next/link";
import { guard } from "../access";
import { browse } from "@/modules/content/service";
import {
  paging,
  typeLabels,
  visibilityLabels,
  statusLabels,
} from "@/modules/content/model";
import Restore from "./restore";
export default async function Posts({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  await guard();
  const input = await searchParams;
  const trash = input.scope === "trash";
  const query = paging.safeParse(input);
  const { page, q } = query.success ? query.data : paging.parse({});
  const { data, meta } = browse({ page, q }, trash ? "trash" : "admin");
  const url = (n: number) =>
    "?" +
    new URLSearchParams({
      scope: trash ? "trash" : "admin",
      q,
      page: String(n),
    });
  return (
    <main className="desk">
      <header>
        <Link href="/admin/media">媒体库</Link>
        <Link prefetch={false} href="/admin">
          ← 账号
        </Link>
        <Link prefetch={false} href="/">
          查看站点
        </Link>
        <Link
          prefetch={false}
          className="end"
          href={trash ? "/admin/posts" : "?scope=trash"}
        >
          {trash ? "返回内容" : "回收站"}
        </Link>
      </header>
      <section>
        <nav>
          <h1>
            {trash ? "回收站" : "内容管理"} · {meta.total}
          </h1>
          {!trash && (
            <Link
              prefetch={false}
              className="action end"
              href="/admin/posts/new"
            >
              新建内容
            </Link>
          )}
        </nav>
        <form role="search">
          <input
            name="q"
            aria-label="搜索标题"
            placeholder="搜索标题，按回车确认"
            defaultValue={q}
          />
          {trash && <input type="hidden" name="scope" value="trash" />}
        </form>
        {!data.length && <p>{q ? "没有匹配的内容" : "这里还没有内容。"}</p>}
        {data.map((p) => (
          <article key={p.id}>
            <div>
              <small>
                {typeLabels[p.type]} · {statusLabels[p.status]} ·{" "}
                {visibilityLabels[p.visibility]} · #{p.publicId}
              </small>
              {trash ? (
                p.title
              ) : (
                <Link prefetch={false} href={"/admin/posts/" + p.id}>
                  {p.title}
                </Link>
              )}
            </div>
            {trash ? (
              <Restore id={p.id} version={p.version} />
            ) : (
              <Link prefetch={false} href={"/admin/posts/" + p.id + "/preview"}>
                预览
              </Link>
            )}
          </article>
        ))}
        <nav>
          {page > 1 && (
            <Link prefetch={false} href={url(page - 1)}>
              上一页
            </Link>
          )}
          {page * meta.pageSize < meta.total && (
            <Link prefetch={false} href={url(page + 1)}>
              下一页
            </Link>
          )}
        </nav>
      </section>
    </main>
  );
}
