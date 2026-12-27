import type { ContentBlock } from "@/modules/editor/blocks";
import { Blocks } from "./blocks";
type Term = { name: string; id: string };
type Article = {
  title: string;
  excerpt: string;
  publishedAt: number | null;
  contentJson: ContentBlock[];
  tags: Term[];
  categories: Term[];
};
export function Reader({ post }: { post: Article }) {
  return (
    <div className="reading">
      <div className="byline">
        {post.publishedAt
          ? new Date(post.publishedAt).toISOString().slice(0, 10)
          : "尚未发布"}{" "}
        {post.categories.map((t) => (
          <span key={t.id}>{t.name}</span>
        ))}
      </div>
      <h1>{post.title}</h1>
      {post.excerpt && <p className="intro">{post.excerpt}</p>}
      <Blocks rows={post.contentJson} />
      <footer>
        {post.tags.map((t) => (
          <span key={t.id}>#{t.name} </span>
        ))}
      </footer>
    </div>
  );
}
