import { wikiTargets } from "@/modules/knowledge/service";
import { dateLabel, readingMinutes } from "@/modules/content/catalog";
import { topicsPath } from "@/themes/default/feed";
import Link from "next/link";
import type { ContentBlock } from "@/modules/editor/blocks";
import { Blocks } from "./blocks";
import ReadingTools from "@/components/reading/tools";
type Term = { slug: string; name: string; id: string };
type Article = {
  type: string;
  id: string;
  title: string;
  excerpt: string;
  publishedAt: number | null;
  updatedAt?: number;
  contentJson: ContentBlock[];
  tags: Term[];
  categories: Term[];
};
export function Reader({
  post,
  ids,
  preview = false,
}: {
  post: Article;
  preview?: boolean;
  ids?: Map<ContentBlock, string>;
}) {
  return (
    <div className="reading">
      {post.type !== "page" && (
        <div className="byline ink-meta">
          {post.publishedAt ? dateLabel(post.publishedAt) : "尚未发布"} ·{" "}
          {readingMinutes(post.contentJson)} 分钟阅读{" "}
          {post.categories.map((t) => (
            <Link key={t.id} href={topicsPath("categories", t.slug)}>
              {t.name}
            </Link>
          ))}
        </div>
      )}
      <h1>{post.title}</h1>
      {!preview && post.type === "post" && <ReadingTools />}
      {post.excerpt && <p className="intro">{post.excerpt}</p>}
      <div className="ink-prose">
        <Blocks
          targets={wikiTargets(post.id, preview)}
          ids={ids}
          rows={post.contentJson}
        />
      </div>
      {post.type !== "page" && (
        <footer className="ink-keywords">
          {!preview && post.updatedAt && (
            <time dateTime={new Date(post.updatedAt).toISOString()}>
              最后更新于 {dateLabel(post.updatedAt)}
            </time>
          )}
          {post.tags.map((t) => (
            <Link key={t.id} href={topicsPath("tags", t.slug)}>
              # {t.name}{" "}
            </Link>
          ))}
        </footer>
      )}
    </div>
  );
}
