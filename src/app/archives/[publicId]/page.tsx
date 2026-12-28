import { Standalone } from "@/themes/default/standalone";
import { Related } from "@/themes/default/related";
import { Neighbors } from "@/themes/default/neighbors";
import { catalog } from "@/modules/content/catalog";
import { Outline } from "@/themes/default/outline";
import { headings } from "@/modules/reading/anchors";
import { Shell } from "@/themes/default/shell";
import { siteSettings } from "@/modules/themes/site";
import Link from "next/link";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { legacyTarget } from "@/modules/content/repository";
import { numberId, pathFor } from "@/modules/content/model";
import { readPublic } from "@/modules/content/service";
import { Reader } from "../../reader";
import { Share } from "@/components/reading/share";
import { markdownPath } from "@/modules/content/discovery";
import { documentMetadata, StructuredData } from "@/app/seo";
export const dynamic = "force-dynamic";
const lookup = cache(readPublic);
type Props = { params: Promise<{ publicId: string }> };
export async function generateMetadata({ params }: Props) {
  const row = lookup((await params).publicId);
  if (!row) return { title: "内容不存在", robots: { index: false } };
  return documentMetadata(row);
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
  if (row.type === "page")
    return (
      <>
        <StructuredData row={row} />
        <Standalone post={row} />
      </>
    );
  const entries =
    row.type === "post" && row.visibility === "public" ? catalog().rows : [];
  const { ids, items } = headings(row.contentJson);
  return (
    <Shell
      site={siteSettings()}
      active="/archives"
      track={row.visibility === "public" && row.publicId}
    >
      <StructuredData row={row} />
      <main className="ink-story">
        <div>
          <Link href="/archives" className="ink-back">
            ← 文章归档
          </Link>
          <Reader post={row} ids={ids} />
          <Share
            canonical={row.canonicalUrl}
            markdown={
              row.visibility === "public"
                ? markdownPath(row.publicId)
                : undefined
            }
          />
          <Neighbors entries={entries} id={row.publicId} />
          <Related entries={entries} id={row.publicId} />
        </div>
        <Outline
          key={row.publicId}
          items={items}
          post={row.visibility === "public" ? row.publicId : undefined}
        />
      </main>
    </Shell>
  );
}
