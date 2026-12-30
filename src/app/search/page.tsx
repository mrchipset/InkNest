import { catalog, search, paginate } from "@/modules/content/catalog";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "@/themes/default/shell";
import { Feed } from "@/themes/default/feed";
export const dynamic = "force-dynamic";
export const metadata = { title: "搜索文章", robots: { index: false } };
export default async function Search({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const results = query ? paginate(search(catalog().rows, query), page) : null;
  return (
    <Shell site={siteSettings()} active="/search">
      <main id="main-content" tabIndex={-1} className="ink-story">
        <h1>搜索文章</h1>
        <form role="search" action="/search" className="ink-search">
          <input
            type="search"
            name="q"
            aria-label="关键词"
            maxLength={100}
            placeholder="搜索标题、摘要或正文"
            defaultValue={query}
            required
          />
          <button>搜索</button>
        </form>
        {results && (
          <>
            <p>
              「{query}」找到 {results.total} 篇文章
            </p>
            <Feed
              data={results}
              base={"/search?q=" + encodeURIComponent(query)}
            />
          </>
        )}
      </main>
    </Shell>
  );
}
