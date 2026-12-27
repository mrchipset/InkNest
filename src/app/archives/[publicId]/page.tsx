import { Shell } from "@/themes/default/shell";
import { siteSettings } from "@/modules/themes/site";
import Link from "next/link";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { legacyTarget } from "@/modules/content/repository";
import { numberId, pathFor } from "@/modules/content/model";
import { readPublic } from "@/modules/content/service";
import { Reader } from "../../reader";
export const dynamic = "force-dynamic";
const lookup = cache(readPublic);
type Props = { params: Promise<{ publicId: string }> };
export async function generateMetadata({ params }: Props) {
  const row = lookup((await params).publicId);
  if (!row) return { title: "内容不存在", robots: { index: false } };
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
export default async function Article({ params }: Props) {
  const { publicId } = await params;
  const row = lookup(publicId);
  if (!row) {
    const id = numberId.safeParse(publicId);
    const target = id.success && legacyTarget(pathFor(id.data));
    if (target) permanentRedirect(pathFor(target));
    notFound();
  }
  return (
    <Shell site={siteSettings()} active="/archives">
      <main className="ink-story">
        <div>
          <Link href="/archives" className="ink-back">
            ← 文章归档
          </Link>
          <Reader post={row} />
        </div>
      </main>
    </Shell>
  );
}
