import { Shell } from "@/themes/default/shell";
import { Shelf } from "@/themes/default/series";
import { siteSettings } from "@/modules/themes/site";
import { seriesDirectory } from "@/modules/content/series";
import { absolute } from "@/modules/content/discovery";
export const dynamic = "force-dynamic";
export function generateMetadata() {
  return {
    title: "全部专栏 · " + siteSettings().name,
    alternates: { canonical: absolute("/series") },
  };
}
export default function Page() {
  const groups = seriesDirectory();
  return (
    <Shell site={siteSettings()} active="/series">
      <main id="main-content" tabIndex={-1}>
        <h1>全部专栏</h1>
        {groups.length ? <Shelf groups={groups} /> : <p>暂无公开专栏</p>}
      </main>
    </Shell>
  );
}
