import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { Shell } from "@/themes/default/shell";
import { Chapters } from "@/themes/default/chapters";
import { siteSettings } from "@/modules/themes/site";
import { publicSeries } from "@/modules/content/series";
import { numberId, pathFor } from "@/modules/content/model";
import { absolute } from "@/modules/content/discovery";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };
const lookup = cache((input: string) => {
  const id = numberId.safeParse(input);
  const group = id.success && publicSeries({ id: id.data })[0];
  if (!group) notFound();
  return group;
});
export async function generateMetadata({ params }: Props) {
  const group = lookup((await params).id),
    canonical = absolute("/series/" + group.id);
  return {
    title: group.title + " · " + siteSettings().name,
    description: group.description,
    alternates: { canonical, types: { "text/markdown": canonical + ".md" } },
  };
}
export default async function Page({ params }: Props) {
  const group = lookup((await params).id);
  const json = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    url: absolute("/series/" + group.id),
    name: group.title,
    description: group.description,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: group.items.length,
      itemListElement: group.items.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: p.title,
        url: absolute(pathFor(p.publicId)),
      })),
    },
  }).replace(/</g, "\\u003c");
  return (
    <Shell site={siteSettings()} active="/series">
      <main id="main-content" tabIndex={-1} className="series-page">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: json }}
        />
        <Link href="/series">← 全部专栏</Link>
        <h1>{group.title}</h1>
        <p>{group.description}</p>
        <Chapters group={group} />
        <a href={"/series/" + group.id + ".md"}>Markdown 目录 ↗</a>
      </main>
    </Shell>
  );
}
