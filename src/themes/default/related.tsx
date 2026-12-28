import Link from "next/link";
import { pathFor } from "@/modules/content/model";
import { paginate, type Entry, type Topic } from "@/modules/content/catalog";
function matches(a: Topic[], b: Topic[]) {
  return a.filter((t) => b.some((other) => other.slug === t.slug)).length;
}
export function Related({ entries, id }: { entries: Entry[]; id: number }) {
  const post = entries.find((e) => e.publicId === id);
  if (!post) return null;
  const position = entries.indexOf(post);
  const related = entries
    .filter((e, i) => Math.abs(i - position) > 1)
    .map((e) => ({
      e,
      score:
        2 * matches(e.tags, post.tags) + matches(e.categories, post.categories),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
  return related.length ? (
    <div className="ink-month ink-next-reads">
      <h2>继续阅读</h2>
      {paginate(
        related.map(({ e }) => e),
        1,
      ).rows.map((e) => (
        <Link prefetch={false} key={e.id} href={pathFor(e.publicId)}>
          <time>{e.date}</time>
          <span>{e.title}</span>
          <small>{e.minutes} 分钟阅读</small>
        </Link>
      ))}
    </div>
  ) : null;
}
