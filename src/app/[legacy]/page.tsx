import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { readPage } from "@/modules/content/service";
import { legacyTarget } from "@/modules/content/repository";
import { contentPath, pathFor } from "@/modules/content/model";
import { Shell } from "@/themes/default/shell";
import { siteSettings } from "@/modules/themes/site";
import { Reader } from "../reader";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ legacy: string }> };
const lookup = cache(readPage);
export async function generateMetadata({ params }: Props) {
  const row = lookup((await params).legacy);
  if (!row) return { title: "页面不存在", robots: { index: false } };
  return {
    title: row.seoTitle || row.title,
    description: row.seoDescription || row.excerpt,
    alternates: { canonical: row.canonicalUrl },
    robots: {
      index: row.visibility === "public",
      follow: row.visibility === "public",
    },
  };
}
export default async function Page({ params }: Props) {
  const { legacy } = await params;
  if (legacy.endsWith(".html")) {
    const target = legacyTarget("/" + legacy);
    if (target) permanentRedirect(pathFor(target));
  }
  const row = lookup(legacy);
  if (!row) notFound();
  return (
    <Shell site={siteSettings()} active={contentPath(row)}>
      <main className="ink-story">
        <Reader post={row} />
      </main>
    </Shell>
  );
}
