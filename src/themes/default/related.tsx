import Link from "next/link";
import { pathFor } from "@/modules/content/model";
import type { Entry, Topic } from "@/modules/content/catalog";
function matches(a: Topic[], b: Topic[]) {
  return a.filter((t) => b.some((other) => other.slug === t.slug)).length;
}
export function Related({ entries, id }: { entries: Entry[]; id: number }) {
  const post = entries.find((e) => e.publicId === id);
  if (!post) return null;
  const related = entries
    .filter((e) => e !== post)
    .map((e) => ({
      e,
      score:
        2 * matches(e.tags, post.tags) + matches(e.categories, post.categories),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  return related.length ? (
    <div className="ink-month">
      <h2>相关文章</h2>
      {related.map(({ e }) => (
        <Link prefetch={false} key={e.id} href={pathFor(e.publicId)}>
          <time>{e.date}</time>
          {e.title}
        </Link>
      ))}
    </div>
  ) : null;
}
