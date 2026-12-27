import Link from "next/link";
import { notFound } from "next/navigation";
import {
  publicCollections,
  publicCollection,
} from "@/modules/knowledge/collections";
import { siteSettings } from "@/modules/themes/site";
import { Shell } from "@/themes/default/shell";
import { pathFor } from "@/modules/content/model";
export const dynamic = "force-dynamic";
export const metadata = { title: "文章集合" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const { slug } = await searchParams;
  if (slug !== undefined && typeof slug !== "string") notFound();
  const active = slug ? publicCollection(slug) : null;
  if (slug && !active) notFound();
  const items = active
    ? active.entries.map((e) => ({
        title: e.title,
        description: "",
        href: pathFor(e.publicId),
      }))
    : publicCollections().map((c) => ({
        ...c,
        href: "/collections?slug=" + encodeURIComponent(c.slug),
      }));
  return (
    <Shell active="/collections" site={siteSettings()}>
      <main className="ink-story">
        {active && <Link href="/collections">← 文章集合</Link>}
        <h1>{active?.title ?? "文章集合"}</h1>
        {active?.description && <p>{active.description}</p>}
        <div className="ink-month">
          {items.map((i) => (
            <div key={i.href}>
              <Link href={i.href}>{i.title}</Link>
              {i.description && <p>{i.description}</p>}
            </div>
          ))}
        </div>
        {!items.length && <p>暂无公开内容</p>}
      </main>
    </Shell>
  );
}
