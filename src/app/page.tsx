import Link from "next/link";
import { seriesDirectory } from "@/modules/content/series";
import { Shelf } from "@/themes/default/series";
import { catalog, paginate } from "@/modules/content/catalog";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "@/themes/default/shell";
import { Landscape } from "@/themes/default/landscape";
import { Feed, Sidebar } from "@/themes/default/feed";
import { homeMetadata, StructuredData } from "./seo";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  return homeMetadata((await searchParams).page);
}
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const site = siteSettings(),
    data = catalog(),
    groups = seriesDirectory(),
    feed = paginate(data.rows, (await searchParams).page);
  return (
    <Shell site={site} active="/">
      <StructuredData />
      <div className="ink-hero">
        <Landscape />
        <div className="ink-wrap">
          <h1>{site.title}</h1>
          <p>{site.description}</p>
          <div className="ink-stats">
            <Link href="/archives">{data.rows.length} 篇文章</Link>
            <Link href="/categories">{data.categories.length} 个分类</Link>
            <Link href="/tags">{data.tags.length} 个标签</Link>
            {!!groups.length && (
              <Link href="/series">{groups.length} 个专栏</Link>
            )}
          </div>
        </div>
      </div>
      <main id="main-content" tabIndex={-1}>
        {feed.page === 1 && <Shelf groups={groups} home />}
        <div className="ink-columns">
          <div>
            <h2 className="ink-heading">最新文章</h2>
            <Feed data={feed} base="/" />
          </div>
          <Sidebar data={data} />
        </div>
      </main>
    </Shell>
  );
}
