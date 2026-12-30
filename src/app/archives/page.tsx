import Link from "next/link";
import { catalog } from "@/modules/content/catalog";
import { pathFor } from "@/modules/content/model";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "@/themes/default/shell";
export const dynamic = "force-dynamic";
export const metadata = { title: "文章归档" };
export default function Archives() {
  const { rows } = catalog();
  const months = Map.groupBy(rows, (r) => r.date.slice(0, 7));
  return (
    <Shell site={siteSettings()} active="/archives">
      <main id="main-content" tabIndex={-1} className="ink-story">
        <h1>文章归档</h1>
        <p>共 {rows.length} 篇文章</p>
        {[...months].map(([key, entries]) => (
          <div className="ink-month" key={key}>
            <h2 id={key}>{key.replace("-", " 年 ")} 月</h2>
            {entries.map((e) => (
              <Link prefetch={false} key={e.id} href={pathFor(e.publicId)}>
                <time dateTime={e.date}>{e.date.slice(5)}</time>
                {e.title}
              </Link>
            ))}
          </div>
        ))}
      </main>
    </Shell>
  );
}
