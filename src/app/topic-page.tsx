import { notFound } from "next/navigation";
import { catalog, paginate } from "@/modules/content/catalog";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "@/themes/default/shell";
import { Feed, Topics, topicsPath } from "@/themes/default/feed";
export type TopicParams = {
  searchParams: Promise<{ slug?: string; page?: string }>;
};
export async function TopicPage({
  kind,
  searchParams,
}: TopicParams & { kind: "categories" | "tags" }) {
  const data = catalog(),
    { slug, page } = await searchParams;
  const label = kind === "categories" ? "分类" : "标签";
  const current = data[kind].find((t) => t.slug === slug);
  if (slug !== undefined && !current) notFound();
  const entries = data.rows.filter((e) => e[kind].some((t) => t.slug === slug));
  return (
    <Shell site={siteSettings()} active={"/" + kind}>
      <main id="main-content" tabIndex={-1} className="ink-story">
        <h1>
          {label}
          {current ? " · " + current.name : ""}
        </h1>
        {current ? (
          <Feed
            data={paginate(entries, page)}
            base={topicsPath(kind, current.slug)}
          />
        ) : data[kind].length ? (
          <Topics items={data[kind]} kind={kind} />
        ) : (
          <p>暂无{label}</p>
        )}
      </main>
    </Shell>
  );
}
