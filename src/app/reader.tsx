import { readingMinutes } from "@/modules/content/catalog";
import { topicsPath } from "@/themes/default/feed";
import Link from "next/link";
import type { ContentBlock } from "@/modules/editor/blocks";
import { Blocks } from "./blocks";
type Term = { slug: string; name: string; id: string };
type Article = {
  title: string;
  excerpt: string;
  publishedAt: number | null;
  contentJson: ContentBlock[];
  tags: Term[];
  categories: Term[];
};
export function Reader({
  post,
  ids,
}: {
  post: Article;
  ids?: Map<ContentBlock, string>;
}) {
  return (
    <div className="reading">
      <div className="byline ink-meta">
        {post.publishedAt
          ? new Date(post.publishedAt).toISOString().slice(0, 10)
          : "尚未发布"}{" "}
        · {readingMinutes(post.contentJson)} 分钟阅读{" "}
        {post.categories.map((t) => (
          <Link key={t.id} href={topicsPath("categories", t.slug)}>
            {t.name}
          </Link>
        ))}
      </div>
      <h1>{post.title}</h1>
      {post.excerpt && <p className="intro">{post.excerpt}</p>}
      <div className="ink-prose">
        <Blocks ids={ids} rows={post.contentJson} />
      </div>
      <footer className="ink-keywords">
        {post.tags.map((t) => (
          <Link key={t.id} href={topicsPath("tags", t.slug)}>
            # {t.name}{" "}
          </Link>
        ))}
      </footer>
    </div>
  );
}
