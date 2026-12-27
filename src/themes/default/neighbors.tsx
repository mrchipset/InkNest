import Link from "next/link";
import { pathFor } from "@/modules/content/model";
import type { Entry } from "@/modules/content/catalog";
export function Neighbors({ entries, id }: { entries: Entry[]; id: number }) {
  const index = entries.findIndex((e) => e.publicId === id);
  if (index < 0 || entries.length < 2) return null;
  const older = entries[index + 1],
    newer = entries[index - 1];
  return (
    <nav aria-label="相邻文章" className="ink-neighbors">
      {older && (
        <Link href={pathFor(older.publicId)}>
          <small>← 上一篇</small>
          {older.title}
        </Link>
      )}
      {newer && (
        <Link href={pathFor(newer.publicId)}>
          <small>下一篇 →</small>
          {newer.title}
        </Link>
      )}
    </nav>
  );
}
