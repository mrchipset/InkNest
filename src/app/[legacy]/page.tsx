import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { readPage } from "@/modules/content/service";
import { legacyTarget } from "@/modules/content/repository";
import { pathFor } from "@/modules/content/model";
import { Standalone } from "@/themes/default/standalone";
import { documentMetadata, StructuredData } from "@/app/seo";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ legacy: string }> };
function segment(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}
const lookup = cache(readPage);
export async function generateMetadata({ params }: Props) {
  const row = lookup(segment((await params).legacy));
  if (!row) return { title: "页面不存在", robots: { index: false } };
  return documentMetadata(row);
}
export default async function Page({ params }: Props) {
  const legacy = segment((await params).legacy);
  if (legacy.endsWith(".html")) {
    const target = legacyTarget("/" + legacy);
    if (target) permanentRedirect(pathFor(target));
  }
  const row = lookup(legacy);
  if (!row) notFound();
  return (
    <>
      <StructuredData row={row} />
      <Standalone post={row} />
    </>
  );
}
