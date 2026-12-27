import { browse } from "@/modules/content/service";
import { pathFor } from "@/modules/content/model";
import { z } from "zod";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = z.coerce
    .number()
    .int()
    .positive()
    .max(1000000)
    .catch(1)
    .parse((await searchParams).page);
  const { data, meta } = browse({ page }, "public");
  return (
    <main className="book">
      <header>
        <b aria-hidden="true">P</b>Personal CMS
        <Link className="end" href="/admin" prefetch={false}>
          管理
        </Link>
      </header>
      <h1>文章</h1>
      {!data.length && <p>暂无公开文章。</p>}
      {data.map((p) => (
        <a className="entry" key={p.id} href={pathFor(p.publicId)}>
          <small>{new Date(p.publishedAt!).toISOString().slice(0, 10)}</small>
          <h2>{p.title}</h2>
          {p.excerpt && <p>{p.excerpt}</p>}
        </a>
      ))}
      <nav>
        {page > 1 && <a href={"?page=" + (page - 1)}>上一页</a>}
        {page * meta.pageSize < meta.total && (
          <a href={"?page=" + (page + 1)}>下一页</a>
        )}
      </nav>
    </main>
  );
}
